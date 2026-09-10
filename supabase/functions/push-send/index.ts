// Kwiko — push-send
//
// The one place that ever talks to Expo's push API or writes notification_log.
// Everything else — the order-status trigger, the restock trigger, the
// notification-cron job — decides WHO gets notified and WHAT it says, then
// hands a list of {owner_type, owner_id, category, title, body, ...} items
// here. This function does not decide anything; it just delivers and logs.
// Keeping delivery in one place means there is exactly one spot that knows
// how to chunk requests to Expo, one spot that retires a dead token, and one
// spot that writes the row the in-app Notifications screen reads — so those
// three things can never drift out of sync with each other.
//
// Called two ways, both server-to-server, never by the app directly:
//  - Postgres triggers (order status change, restock) via pg_net, for a
//    single item that just happened.
//  - supabase/functions/notification-cron, in a batch, for things that were
//    decided by "who has been idle for 2 hours" rather than by an event.
//
// Auth: a shared secret in the x-kwiko-secret header, not a Supabase JWT.
// Both callers are inside your own project (a Postgres trigger, another Edge
// Function), so there is no end user session to check — verify_jwt is off
// for this function, and this header is what stands in for it. Set the
// DISPATCH_SECRET env var on this function (Edge Functions → push-send →
// Secrets) to the SAME string you put in private.app_config's
// 'dispatch_secret' row. See KWIKO-008-NOTES.md.

import { createClient } from 'jsr:@supabase/supabase-js@2';

interface Item {
  owner_type: 'customer' | 'merchant';
  owner_id: string;
  category: string;
  related_type?: string | null;
  related_id?: string | null;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
// Expo accepts up to 100 messages per request.
const CHUNK_SIZE = 100;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const expected = Deno.env.get('DISPATCH_SECRET');
  const given = req.headers.get('x-kwiko-secret');
  if (!expected || !given || given !== expected) {
    // Wrong secret, or the function's own secret was never set — either way
    // this is not a call we should act on. Not distinguishing the two in the
    // response keeps a caller from being able to probe whether the secret is
    // configured at all.
    return new Response('Unauthorized', { status: 401 });
  }

  let items: Item[] = [];
  try {
    const body = await req.json();
    items = Array.isArray(body?.items) ? body.items : [];
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  if (items.length === 0) {
    return new Response(JSON.stringify({ logged: 0, sent: 0 }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // 1. Log every item regardless of whether a push token exists. The in-app
  //    Notifications screen has to show "your order was packed" even for a
  //    customer who has never granted push permission, or who is still on
  //    Expo Go (which cannot receive push at all — see the notes) — the
  //    history should not depend on delivery having worked.
  const logRows = items.map((it) => ({
    owner_type: it.owner_type,
    owner_id: it.owner_id,
    category: it.category,
    related_type: it.related_type ?? null,
    related_id: it.related_id ?? null,
    title: it.title,
    body: it.body,
  }));
  const { error: logError } = await supabase.from('notification_log').insert(logRows);
  if (logError) {
    console.error('[push-send] notification_log insert failed:', logError.message);
    // Not fatal — a customer who never sees "packed" in their in-app history
    // is a smaller problem than one whose phone never buzzed at all, so
    // delivery below still goes ahead.
  }

  // 2. Look up active tokens for every owner in this batch, one query rather
  //    than one per item.
  const ownerKeys = Array.from(new Set(items.map((it) => `${it.owner_type}:${it.owner_id}`)));
  const ownerTypes = Array.from(new Set(items.map((it) => it.owner_type)));
  const ownerIds = Array.from(new Set(items.map((it) => it.owner_id)));

  const { data: tokenRows, error: tokenError } = await supabase
    .from('push_tokens')
    .select('id, owner_type, owner_id, token')
    .in('owner_type', ownerTypes)
    .in('owner_id', ownerIds)
    .eq('is_active', true);

  if (tokenError) {
    console.error('[push-send] push_tokens lookup failed:', tokenError.message);
  }

  const tokensByOwner = new Map<string, { id: string; token: string }[]>();
  for (const row of tokenRows ?? []) {
    const key = `${row.owner_type}:${row.owner_id}`;
    const list = tokensByOwner.get(key) ?? [];
    list.push({ id: row.id, token: row.token });
    tokensByOwner.set(key, list);
  }

  // 3. Build one Expo message per (item, token) pair — a customer with two
  //    devices should get the push on both.
  const messages: { to: string; title: string; body: string; data: Record<string, unknown>; sound: string; tokenId: string }[] = [];
  for (const it of items) {
    const tokens = tokensByOwner.get(`${it.owner_type}:${it.owner_id}`) ?? [];
    for (const t of tokens) {
      messages.push({
        to: t.token,
        title: it.title,
        body: it.body,
        data: { category: it.category, related_type: it.related_type ?? null, related_id: it.related_id ?? null, ...(it.data ?? {}) },
        sound: 'default',
        tokenId: t.id,
      });
    }
  }

  let sent = 0;
  const deadTokenIds: string[] = [];

  for (const group of chunk(messages, CHUNK_SIZE)) {
    try {
      const resp = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate' },
        body: JSON.stringify(group.map(({ to, title, body, data, sound }) => ({ to, title, body, data, sound }))),
      });
      // Read as text first, not resp.json() directly — a body can only be
      // read once, and a non-JSON error body (an HTML rate-limit page, say)
      // would otherwise throw before we get a chance to log what came back.
      const rawText = await resp.text().catch(() => '<unreadable>');
      let json: any = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        // leave json null — handled by the !Array.isArray check below
      }
      const rawTickets = json?.data;

      if (!resp.ok || !Array.isArray(rawTickets)) {
        // A non-2xx status (rate limit, malformed batch, Expo outage) or a
        // response shape that isn't the documented array-of-tickets both fell
        // through silently before this check — up to CHUNK_SIZE messages
        // would just vanish with no trace anywhere. Log everything useful for
        // diagnosing which: status, and Expo's own error body if it sent one
        // (rate-limit/malformed-request responses come back as `{errors:
        // [...]}` rather than `{data: [...]}`).
        console.error(
          '[push-send] non-standard Expo response, dropping chunk of',
          group.length,
          '— status:',
          resp.status,
          'body:',
          rawText.slice(0, 1000)
        );
        continue;
      }

      const tickets: { status?: string; message?: string; details?: { error?: string } }[] = rawTickets;

      tickets.forEach((ticket, i) => {
        const msg = group[i];
        if (!msg) return;
        if (ticket?.status === 'ok') {
          sent += 1;
        } else if (ticket?.details?.error === 'DeviceNotRegistered') {
          // The app was uninstalled, or the token otherwise died. Retiring it
          // here means the next send to this owner does not keep failing
          // against a token that will never work again.
          deadTokenIds.push(msg.tokenId);
        } else {
          console.error('[push-send] Expo ticket error:', ticket?.message ?? 'unknown');
        }
      });
    } catch (err) {
      console.error('[push-send] Expo request failed:', (err as Error).message);
    }
  }

  if (deadTokenIds.length > 0) {
    await supabase.from('push_tokens').update({ is_active: false }).in('id', deadTokenIds);
  }

  return new Response(JSON.stringify({ logged: logRows.length, sent, retired: deadTokenIds.length }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
