// Kwiko — sms-hook
//
// The bridge between Supabase Auth and MSG91. Supabase generates the OTP,
// decides when it expires, and verifies it when the customer types it back.
// This function's only job is to get those six digits onto a phone.
//
// WHY IT IS BUILT THIS WAY, AND NOT THE OTHER WAY
//
// MSG91 has its own OTP product that generates and verifies codes for you.
// Using it would have been fewer moving parts and would also have been the
// wrong choice, because verifying an OTP is how a Supabase Auth session gets
// created, and a session is the entire point. With MSG91 owning verification
// you end up holding a "yes, that was the right code" from a third party and
// no signed session — which means auth.uid() is still null, which means every
// policy in 010_auth_roles.sql is still unenforceable, which means the app is
// exactly where it was before. So: Supabase owns the OTP lifecycle, MSG91 is
// a delivery pipe, and the app gets a real JWT at the end of it.
//
// HOW TO DEPLOY IT
//
//   1. supabase functions deploy sms-hook --no-verify-jwt
//
//      --no-verify-jwt matters. Supabase Auth calls this hook BEFORE anyone
//      is signed in — there is no JWT yet, by definition. The request is
//      authenticated by the webhook signature instead, which is checked below
//      and is not optional.
//
//   2. Dashboard → Authentication → Hooks → Send SMS hook → enable, point it
//      at this function's URL. Supabase shows you a signing secret that looks
//      like `v1,whsec_...`. Copy it.
//
//   3. Dashboard → Edge Functions → sms-hook → Secrets, set:
//
//        SEND_SMS_HOOK_SECRET   the v1,whsec_... value from step 2
//        MSG91_AUTHKEY          MSG91 dashboard → API → Auth key
//        MSG91_TEMPLATE_ID      the DLT flow/template id for your OTP SMS
//        MSG91_OTP_VAR          optional; the variable name inside that
//                               template. Defaults to "otp". If your approved
//                               DLT template reads "Your {#var#} is ..." then
//                               MSG91 names it var1 and you set that here.
//
//   4. Authentication → Providers → Phone → enable.
//
// BEFORE MSG91 IS FUNDED
//
// Set DEV_LOG_OTP=true and the code is written to this function's logs
// instead of being sent, so you can test the whole login flow end to end with
// no SMS credits and no DLT approval. It refuses to do that unless the
// variable is exactly "true", and it says loudly in the logs that it did.
// Turn it off before a real customer ever installs the app: with it on,
// anyone who can read your function logs can sign in as anybody.

import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';

const MSG91_FLOW_URL = 'https://control.msg91.com/api/v5/flow/';

interface SendSmsPayload {
  user: {
    id: string;
    phone: string;
  };
  sms: {
    otp: string;
  };
}

// Supabase hands over the secret as `v1,whsec_<base64>`; the standardwebhooks
// constructor wants just the base64 part. Accepting both spellings means a
// copy-paste that includes the prefix does not fail at 3am with a signature
// error that looks like a key mismatch.
function normalizeSecret(raw: string): string {
  return raw.startsWith('v1,whsec_') ? raw.slice('v1,whsec_'.length) : raw;
}

// MSG91 wants the country code and no plus: '919876543210'. Supabase stores
// the phone without a plus already, but a stray one costs nothing to strip
// and a rejected send costs a login.
function toMsg91Mobile(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function sendViaMsg91(mobile: string, otp: string): Promise<string | null> {
  const authkey = Deno.env.get('MSG91_AUTHKEY');
  const templateId = Deno.env.get('MSG91_TEMPLATE_ID');
  const otpVar = Deno.env.get('MSG91_OTP_VAR') ?? 'otp';

  if (!authkey || !templateId) {
    return 'MSG91 is not configured (MSG91_AUTHKEY / MSG91_TEMPLATE_ID)';
  }

  // realTimeResponse asks MSG91 to tell us in this same request whether the
  // message was accepted, rather than returning a job id we would never look
  // at again. A login is a foreground action — the customer is watching a
  // spinner — so a failure needs to surface now, not in a webhook later.
  const body = {
    template_id: templateId,
    short_url: '0',
    realTimeResponse: '1',
    recipients: [
      {
        mobiles: mobile,
        [otpVar]: otp,
      },
    ],
  };

  let response: Response;
  try {
    response = await fetch(MSG91_FLOW_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
        authkey,
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    return `MSG91 unreachable: ${e instanceof Error ? e.message : String(e)}`;
  }

  const text = await response.text();

  if (!response.ok) {
    return `MSG91 HTTP ${response.status}: ${text.slice(0, 300)}`;
  }

  // MSG91 answers 200 with {"type":"error","message":"..."} for a rejected
  // template, an empty wallet, or a DND number. Treating HTTP 200 as success
  // would leave the customer watching a spinner for an SMS that was never
  // going to arrive, so the body is checked too.
  try {
    const parsed = JSON.parse(text);
    if (parsed?.type === 'error') {
      return `MSG91 rejected the send: ${parsed?.message ?? text.slice(0, 300)}`;
    }
  } catch {
    // Not JSON. MSG91 occasionally answers with a bare request id string on
    // success, so an unparseable 200 is not itself a failure.
  }

  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const secret = Deno.env.get('SEND_SMS_HOOK_SECRET');
  if (!secret) {
    console.error('[sms-hook] SEND_SMS_HOOK_SECRET is not set — refusing every request');
    return new Response(
      JSON.stringify({ error: { http_code: 500, message: 'Hook is not configured' } }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const raw = await req.text();

  // The signature check is what stands in for a JWT here. Without it this
  // endpoint is a public "send an SMS to any number with any six digits in
  // it" button, payable from your MSG91 wallet.
  let payload: SendSmsPayload;
  try {
    const wh = new Webhook(normalizeSecret(secret));
    payload = wh.verify(raw, Object.fromEntries(req.headers)) as SendSmsPayload;
  } catch (e) {
    console.error('[sms-hook] signature verification failed:', e instanceof Error ? e.message : e);
    return new Response(
      JSON.stringify({ error: { http_code: 401, message: 'Invalid signature' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const phone = payload?.user?.phone ?? '';
  const otp = payload?.sms?.otp ?? '';
  if (!phone || !otp) {
    return new Response(
      JSON.stringify({ error: { http_code: 400, message: 'Missing phone or otp' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const mobile = toMsg91Mobile(phone);

  if (Deno.env.get('DEV_LOG_OTP') === 'true') {
    console.warn(
      `[sms-hook] DEV_LOG_OTP IS ON — no SMS sent. Code for ${mobile} is ${otp}. ` +
        `Anyone who can read these logs can sign in as this number. Turn this off before launch.`
    );
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  const failure = await sendViaMsg91(mobile, otp);
  if (failure) {
    // The message is surfaced to the app through Supabase Auth's error
    // response, so it has to be safe to show a stranger: it says the code
    // could not be sent and never repeats the code itself.
    console.error('[sms-hook]', failure);
    return new Response(
      JSON.stringify({
        error: {
          http_code: 502,
          message: 'Could not send the verification code. Please try again in a moment.',
        },
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // An empty 200 is what Supabase reads as "delivered, carry on".
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
});
