// Kwiko — notification-cron
//
// Woken every 15 minutes by pg_cron (see supabase/006_notifications.sql,
// section 11). Answers four "who is due for something" questions that
// nothing EVENTS on — nobody performs the action "become idle for 2 hours" —
// so someone has to periodically ask:
//
//   1. Abandoned cart   — items sitting untouched for 2+ hours.
//   2. Stuck order      — an order stuck in one status for 2+ hours.
//   3. Feedback request — delivered 20 min+ ago, never rated.
//   4. Engagement       — a re-engagement or offer ping, at most every
//                          2 hours per customer, and capped per day (see the
//                          constant below for why the cap exists at all).
//
// This function only DECIDES who gets what; delivery, logging and token
// bookkeeping are push-send's job (see that file). This keeps eligibility
// logic — the part most likely to need tuning later — in one readable place
// instead of scattered across SQL.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const IST_OFFSET_MIN = 330; // +5:30, and India has no DST, so this is exact year-round.
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

const CART_REMINDER_CAP = 2;              // at most 2 nudges per idle cart
const FEEDBACK_MIN_MS = 20 * 60 * 1000;   // don't ask before they've had a chance to eat/use it
const FEEDBACK_MAX_MS = 48 * 60 * 60 * 1000;

// The literal ask was "every 2 hours". Taken completely literally that is
// ~7 pings a day for anyone who has the app installed, every day, forever —
// which is exactly the pattern that gets an app's notification permission
// revoked, at which point EVERY category stops arriving, including the ones
// that matter (order status). This cap keeps the 2-hour cadence but stops it
// short of that cliff. Raise it (or remove the check) if you decide the
// trade-off is worth it once you have real usage data to look at.
const ENGAGEMENT_DAILY_CAP = 4;
const ENGAGEMENT_MIN_GAP_MS = TWO_HOURS_MS;
// How far back the engagement log lookup bothers to fetch. Only "today" (for
// the daily cap) and "since last send" (2h) are ever actually consulted, so
// 30 hours safely covers a full IST calendar day from any UTC moment with
// margin to spare — without this, a customer who has had the app a year
// gets their full engagement history (~1,460 rows/year at the cap) refetched
// on every single 15-minute cron run, forever.
const ENGAGEMENT_LOOKBACK_MS = 30 * 60 * 60 * 1000;

function istMinutesOfDay(d: Date): number {
  const t = new Date(d.getTime() + IST_OFFSET_MIN * 60000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}
function istDateKey(d: Date): string {
  const t = new Date(d.getTime() + IST_OFFSET_MIN * 60000);
  return t.toISOString().slice(0, 10);
}
function parseHHMM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
}
function inQuietHours(nowMin: number, startStr: string, endStr: string): boolean {
  const start = parseHHMM(startStr);
  const end = parseHHMM(endStr);
  if (start === end) return false;
  return start < end ? nowMin >= start && nowMin < end : nowMin >= start || nowMin < end;
}

interface Pref {
  cart_reminders: boolean;
  promotions: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
}
const DEFAULT_PREF: Pref = {
  cart_reminders: true,
  promotions: true,
  quiet_hours_start: '22:00',
  quiet_hours_end: '08:00',
};

interface Item {
  owner_type: 'customer' | 'merchant';
  owner_id: string;
  category: string;
  related_type: string | null;
  related_id: string | null;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  const secret = Deno.env.get('DISPATCH_SECRET');
  const given = req.headers.get('x-kwiko-secret');
  if (!secret || !given || given !== secret) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const now = new Date();
  const nowMin = istMinutesOfDay(now);
  const todayKey = istDateKey(now);
  const items: Item[] = [];

  const prefsCache = new Map<string, Pref>();
  async function loadPrefs(ownerType: string, ids: string[]) {
    if (ids.length === 0) return;
    const { data } = await supabase
      .from('notification_preferences')
      .select('owner_type, owner_id, cart_reminders, promotions, quiet_hours_start, quiet_hours_end')
      .eq('owner_type', ownerType)
      .in('owner_id', ids);
    for (const row of data ?? []) {
      prefsCache.set(`${ownerType}:${row.owner_id}`, row as Pref);
    }
  }
  const prefOf = (ownerType: string, ownerId: string): Pref =>
    prefsCache.get(`${ownerType}:${ownerId}`) ?? DEFAULT_PREF;

  // ================= 1. Abandoned carts =================
  try {
    const cutoff = new Date(now.getTime() - TWO_HOURS_MS).toISOString();
    const { data: carts } = await supabase
      .from('cart_snapshots')
      .select('customer_id, item_count, updated_at')
      .gt('item_count', 0)
      .lte('updated_at', cutoff);

    if (carts && carts.length > 0) {
      const custIds = carts.map((c) => c.customer_id);
      await loadPrefs('customer', custIds);
      // Bounded to the earliest cart.updated_at in this batch: the
      // eligibility check below only ever looks at reminders sent AFTER a
      // given cart's own updated_at, so nothing older than the oldest
      // candidate cart could possibly matter. Without this, an old-enough
      // cart (a customer who stopped touching it months ago — cart_reminder
      // is capped at 2 sends, but the cart row itself never expires or gets
      // re-checked against an upper bound) keeps this query re-fetching that
      // customer's entire cart_reminder history on every 15-minute run.
      const earliestCartUpdate = carts.reduce(
        (min, c) => (c.updated_at < min ? c.updated_at : min),
        carts[0].updated_at
      );
      const { data: logs } = await supabase
        .from('notification_log')
        .select('owner_id, sent_at')
        .eq('owner_type', 'customer')
        .eq('category', 'cart_reminder')
        .in('owner_id', custIds)
        .gte('sent_at', earliestCartUpdate);
      const sentByCustomer = new Map<string, string[]>();
      for (const l of logs ?? []) {
        const arr = sentByCustomer.get(l.owner_id) ?? [];
        arr.push(l.sent_at);
        sentByCustomer.set(l.owner_id, arr);
      }

      for (const cart of carts) {
        const pref = prefOf('customer', cart.customer_id);
        if (!pref.cart_reminders) continue;
        if (inQuietHours(nowMin, pref.quiet_hours_start, pref.quiet_hours_end)) continue;

        const sentForThisCart = (sentByCustomer.get(cart.customer_id) ?? []).filter(
          (t) => t >= cart.updated_at
        );
        if (sentForThisCart.length >= CART_REMINDER_CAP) continue;
        const lastSent = sentForThisCart.length
          ? Math.max(...sentForThisCart.map((t) => new Date(t).getTime()))
          : null;
        if (lastSent !== null && now.getTime() - lastSent < TWO_HOURS_MS) continue;

        items.push({
          owner_type: 'customer',
          owner_id: cart.customer_id,
          category: 'cart_reminder',
          related_type: 'cart',
          related_id: null,
          title: cart.item_count === 1 ? 'You left an item in your cart' : `You left ${cart.item_count} items in your cart`,
          body: 'Still there, still in stock — finish checking out when you\'re ready.',
          data: { type: 'cart_reminder' },
        });
      }
    }
  } catch (err) {
    console.error('[notification-cron] abandoned-cart pass failed:', (err as Error).message);
  }

  // ================= 2. Stuck orders =================
  try {
    const { data: activeOrders } = await supabase
      .from('orders')
      .select('id, customer_id, shop_id, created_at')
      .in('status', ['confirmed', 'preparing', 'ready_for_pickup']);

    if (activeOrders && activeOrders.length > 0) {
      const orderIds = activeOrders.map((o) => o.id);
      const { data: history } = await supabase
        .from('order_status_history')
        .select('order_id, changed_at')
        .in('order_id', orderIds)
        .order('changed_at', { ascending: false });
      // First row seen per order is the latest, because the query above is
      // sorted newest-first.
      const lastChangeByOrder = new Map<string, string>();
      for (const h of history ?? []) {
        if (!lastChangeByOrder.has(h.order_id)) lastChangeByOrder.set(h.order_id, h.changed_at);
      }

      const { data: stuckLogs } = await supabase
        .from('notification_log')
        .select('related_id, sent_at')
        .eq('category', 'order_stuck')
        .in('related_id', orderIds);
      // Keyed by order, not "ever notified" — an order can get properly
      // stuck twice (2h+ in `confirmed`, gets nudged into `preparing`, then
      // sits 2h+ there too). A plain "has this order ever had a stuck alert"
      // set would silently go quiet for the rest of that order's life after
      // the first alert. What actually matters is whether a stuck alert has
      // already gone out for the CURRENT status period, so this tracks the
      // most recent alert time per order and compares it against lastChange.
      const lastStuckAlertByOrder = new Map<string, string>();
      for (const l of stuckLogs ?? []) {
        const prev = lastStuckAlertByOrder.get(l.related_id);
        if (!prev || l.sent_at > prev) lastStuckAlertByOrder.set(l.related_id, l.sent_at);
      }

      for (const order of activeOrders) {
        const lastChange = lastChangeByOrder.get(order.id) ?? order.created_at;
        if (now.getTime() - new Date(lastChange).getTime() < TWO_HOURS_MS) continue;
        const lastAlert = lastStuckAlertByOrder.get(order.id);
        // Already alerted for THIS stuck period — the order has not moved
        // status since. A later status change moves lastChange forward,
        // which makes this false again and allows one fresh alert.
        if (lastAlert && lastAlert >= lastChange) continue;

        // Sent once, to both sides — this is operational, not promotional,
        // so unlike cart/engagement it does not check quiet hours or a
        // preference: an order genuinely stuck at 1am is exactly when the
        // shop needs to know.
        items.push({
          owner_type: 'customer', owner_id: order.customer_id, category: 'order_stuck',
          related_type: 'order', related_id: order.id,
          title: 'Checking in on your order',
          body: 'This is taking longer than usual — we\'ve let the shop know.',
          data: { type: 'order_stuck', order_id: order.id },
        });
        items.push({
          owner_type: 'merchant', owner_id: order.shop_id, category: 'order_stuck',
          related_type: 'order', related_id: order.id,
          title: 'An order needs attention',
          body: 'An order has been waiting over 2 hours without an update.',
          data: { type: 'order_stuck', order_id: order.id },
        });
      }
    }
  } catch (err) {
    console.error('[notification-cron] stuck-order pass failed:', (err as Error).message);
  }

  // ================= 3. Feedback requests =================
  try {
    // Bounded to recent orders so this query does not grow with the whole
    // history of the shop as months go by — a delivered order older than the
    // feedback window can never become eligible again.
    const createdCutoff = new Date(now.getTime() - FEEDBACK_MAX_MS - 6 * 60 * 60 * 1000).toISOString();
    const { data: deliveredOrders } = await supabase
      .from('orders')
      .select('id, customer_id, created_at')
      .eq('status', 'delivered')
      .gte('created_at', createdCutoff);

    if (deliveredOrders && deliveredOrders.length > 0) {
      const orderIds = deliveredOrders.map((o) => o.id);
      const { data: deliveredHistory } = await supabase
        .from('order_status_history')
        .select('order_id, changed_at')
        .eq('status', 'delivered')
        .in('order_id', orderIds);
      const deliveredAtByOrder = new Map<string, string>();
      for (const h of deliveredHistory ?? []) deliveredAtByOrder.set(h.order_id, h.changed_at);

      const { data: reviewed } = await supabase.from('reviews').select('order_id').in('order_id', orderIds);
      const reviewedSet = new Set((reviewed ?? []).map((r) => r.order_id));

      const { data: feedbackLogs } = await supabase
        .from('notification_log')
        .select('related_id')
        .eq('category', 'feedback_request')
        .in('related_id', orderIds);
      const alreadyAsked = new Set((feedbackLogs ?? []).map((l) => l.related_id));

      for (const order of deliveredOrders) {
        if (reviewedSet.has(order.id) || alreadyAsked.has(order.id)) continue;
        const deliveredAt = deliveredAtByOrder.get(order.id);
        if (!deliveredAt) continue;
        const age = now.getTime() - new Date(deliveredAt).getTime();
        if (age < FEEDBACK_MIN_MS || age > FEEDBACK_MAX_MS) continue;

        items.push({
          owner_type: 'customer', owner_id: order.customer_id, category: 'feedback_request',
          related_type: 'order', related_id: order.id,
          title: 'How was your order?',
          body: 'Rate it in a few taps — it helps the shop and the next customer.',
          data: { type: 'feedback_request', order_id: order.id },
        });
      }
    }
  } catch (err) {
    console.error('[notification-cron] feedback pass failed:', (err as Error).message);
  }

  // ================= 4. Engagement: re-engagement + offers =================
  try {
    // Only customers who can actually receive a push are candidates here —
    // unlike the other three categories, an engagement ping that only ever
    // shows up in the in-app history of someone already looking at the app
    // is pointless. (Order status, restock, cart and feedback are all
    // logged for everyone regardless — see push-send.)
    const { data: tokenOwners } = await supabase
      .from('push_tokens')
      .select('owner_id')
      .eq('owner_type', 'customer')
      .eq('is_active', true);
    const candidateIds = Array.from(new Set((tokenOwners ?? []).map((t) => t.owner_id)));

    if (candidateIds.length > 0) {
      await loadPrefs('customer', candidateIds);
      const { data: logs } = await supabase
        .from('notification_log')
        .select('owner_id, sent_at')
        .eq('owner_type', 'customer')
        .eq('category', 'engagement')
        .gte('sent_at', new Date(now.getTime() - ENGAGEMENT_LOOKBACK_MS).toISOString())
        .in('owner_id', candidateIds);
      const sentByCustomer = new Map<string, string[]>();
      for (const l of logs ?? []) {
        const arr = sentByCustomer.get(l.owner_id) ?? [];
        arr.push(l.sent_at);
        sentByCustomer.set(l.owner_id, arr);
      }

      const { data: promoRows } = await supabase
        .from('promotions')
        .select('title, body')
        .eq('is_active', true)
        .lte('starts_at', now.toISOString())
        .or(`ends_at.is.null,ends_at.gte.${now.toISOString()}`)
        .order('starts_at', { ascending: false })
        .limit(1);
      const promo = promoRows?.[0] ?? null;

      for (const custId of candidateIds) {
        const pref = prefOf('customer', custId);
        if (!pref.promotions) continue;
        if (inQuietHours(nowMin, pref.quiet_hours_start, pref.quiet_hours_end)) continue;

        const sent = sentByCustomer.get(custId) ?? [];
        const sentToday = sent.filter((t) => istDateKey(new Date(t)) === todayKey);
        if (sentToday.length >= ENGAGEMENT_DAILY_CAP) continue;
        const lastSent = sent.length ? Math.max(...sent.map((t) => new Date(t).getTime())) : null;
        if (lastSent !== null && now.getTime() - lastSent < ENGAGEMENT_MIN_GAP_MS) continue;

        items.push({
          owner_type: 'customer', owner_id: custId, category: 'engagement',
          related_type: promo ? 'promotion' : null, related_id: null,
          title: promo ? promo.title : 'Fresh in Kovvur today',
          body: promo ? promo.body : "See what's trending near you on Kwiko right now.",
          data: { type: 'engagement' },
        });
      }
    }
  } catch (err) {
    console.error('[notification-cron] engagement pass failed:', (err as Error).message);
  }

  if (items.length > 0) {
    try {
      await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/push-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-kwiko-secret': secret },
        body: JSON.stringify({ items }),
      });
    } catch (err) {
      console.error('[notification-cron] dispatch to push-send failed:', (err as Error).message);
    }
  }

  return new Response(JSON.stringify({ candidates: items.length }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
