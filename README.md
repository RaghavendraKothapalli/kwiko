# Kovvur Delivery — App

A working starter build: customer app (grocery live, food/medicine/fruit tabs
shown as "coming soon") + merchant order queue, on the architecture we scoped
together — Expo (React Native) + Supabase (database/auth/realtime) + Razorpay
(phase 2) + Google Maps (phase 2, for the rider app).

## What's built right now (real, working code)

- `supabase/schema.sql` — the **full** database schema: customers, shops,
  products, categories, addresses, orders, order_items, order_status_history,
  riders, payments, commissions (via `commission_rate`/`commission_amount`),
  refunds, reviews, complaints. Rider and admin features plug into these same
  tables later — this schema does not need to change when you build phase 2.
- Customer app: phone OTP login → category home screen (grocery live, others
  marked coming soon) → shop list → shop catalogue with cart → checkout
  (COD only) → live stage-based order tracking → order history.
- Merchant mode: incoming-orders queue with accept / reject / start preparing
  / mark ready for pickup, updating in real time via Supabase Realtime.
- Call-to-order icon on the home screen for anyone who'd rather phone in an
  order, per our earlier conversation about not excluding less tech-comfortable
  customers.
- Deep-link scaffolding (`kovvurdelivery://shop/<shopId>`) for the shop QR
  code plan — scanning a shop's QR should jump straight to that shop's page.

## What's deliberately NOT built yet, and why

- **Rider app / admin panel** — the schema supports them, but per our scope
  discussion you run delivery by phone/WhatsApp with your friends for now,
  and use Supabase's own dashboard as your admin panel until order volume
  justifies building real UIs for either.
- **UPI/Razorpay payment** — COD only for now; adding Razorpay later is a
  contained change (new payment flow in Checkout.tsx), not a rewrite.
- **Live GPS tracking** — stage-based tracking (confirmed → preparing →
  picked up → delivered) is what's built, which gives most of the "feels
  alive" delight at a fraction of the engineering cost of real-time GPS.
- **Voice assistant, subscriptions, referrals, platform fee** — all phase-2+
  per our sequencing discussion; add them once you have real usage data.

## Setup — steps you need to do (can't be done from here)

1. **Create a free Supabase project** at supabase.com. In the SQL Editor,
   run `supabase/schema.sql` to create all the tables.
2. **Enable Phone Auth** in Supabase (Authentication → Providers → Phone),
   and connect an SMS provider (MSG91 is commonly used and cost-effective
   in India) so OTP messages actually send.
3. Copy your project's URL and anon key into `src/lib/supabase.ts`.
4. **Add your pilot shops manually** in the Supabase table editor (`shops`
   and `products` tables) to test with real data — no shop-signup screen is
   built yet since you're personally onboarding your first 8-10 shops by
   hand anyway.
5. Run the app:
   ```
   npm install
   npx expo start
   ```
   Scan the QR code with the Expo Go app on an Android phone to test on a
   real device.
6. **Google Play Console account** (₹2,100 one-time) — needed near the end,
   once you're ready to publish, not on day one.

## Suggested 40-50 day plan from here

**Week 1-2 — Get it running with real data.** Set up Supabase, add your
first 5-8 pilot shops and their products by hand, get OTP login actually
sending SMS, place test orders end-to-end on your own phone.

**Week 3-4 — Real-device testing with actual shop owners.** Walk a few
partner shop owners through the merchant order screen on their own phones.
Fix whatever breaks — this is where most of the real bugs surface, not in
code review.

**Week 5 — Polish and Play Store submission.** App icon, splash screen,
Telugu translations for the UI text, privacy policy page, submit to Google
Play (review typically takes a few days — build in buffer here).

**Week 6-7 (buffer, inside your 40-50 day window) — Soft launch.** Bring
your 36 pilot shops online in phased batches per the rollout plan we
discussed, not all at once.

This timeline gets you a real, working, launchable V1 — the rider app,
admin panel, UPI payments, and subscriptions are the natural next phase
once this is live and you have real order data to build them against.
