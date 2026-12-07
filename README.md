# Kwiko

**Hyperlocal quick-commerce for Kovvur, Andhra Pradesh** — groceries, food, medicine and local services, delivered by neighbourhood shops and riders. Built solo, Telugu-first, for a town the big quick-commerce players don't serve.

> **Status:** pre-launch, in active development. Private repository.

---

## What it is

Kwiko is one mobile app with **three faces**, chosen automatically from the verified phone number — there is no role picker:

| Role | What they get |
|---|---|
| **Customer** | Browse shops and categories, search, cart, checkout, live order tracking with delivery-partner position and arrival estimate, order history, ratings, saved addresses, in-app notifications |
| **Shop (merchant)** | Live incoming-orders queue (accept / reject / prepare / ready), catalogue and product editor, schedule and calendar, earnings, dashboard, settings |
| **Delivery partner** | Online/offline toggle, job queue, accept → picked up → delivered, directions, tap-to-call, earnings split into delivery pay vs. cash collected |

## Highlights

- **Real phone-OTP authentication** via Supabase Auth with a custom **SMS hook** (Edge Function) that sends OTPs through MSG91 using DLT-approved templates.
- **Database-enforced roles.** Row-level security policies are written against the signed-in user; the public `anon` key opens nothing on its own. Roles change server-side and reach the phone the next time the app foregrounds — no reinstall.
- **Bilingual, Telugu by default.** Full English + Telugu UI, including terms and conditions per role with versioned, recorded acceptance.
- **Live delivery tracking.** Partner location is shared only while a job is in hand, stored as a single overwritten row per partner (where they are — never where they've been). Customers see distance, an ETA and a progress track; a stale position says so instead of pretending to be current.
- **Push notifications.** Order status, cart reminders, restock alerts and engagement nudges via Expo Notifications + FCM, dispatched by scheduled Edge Functions.
- **Services & slots.** Bookable local services with time-slot picking alongside regular goods.
- **Deep links.** `kwiko://shop/<shopId>` opens a shop directly — designed for printed shop QR codes.
- **Pay on delivery** for V1; online payments are a planned, contained addition.

## Tech stack

| Layer | Tech |
|---|---|
| App | Expo SDK 57, React Native 0.86, React 19, TypeScript |
| Navigation | React Navigation 7 (native stack + bottom tabs) |
| Backend | Supabase — Postgres, Auth, Realtime, Row-Level Security |
| Serverless | Supabase Edge Functions (Deno): `sms-hook`, `push-send`, `notification-cron` |
| Messaging | MSG91 (SMS/OTP), Expo Notifications + Firebase Cloud Messaging (push) |
| Delivery | EAS Build (Android) and EAS Update (OTA) |

## Repository layout

```
App.tsx                  Root: providers, role-based navigators, deep links
src/
  components/            Shared UI (cards, rails, toasts, live order bar, slot picker)
  lib/                   Auth, cart, language/i18n, location, tracking, notifications, theme
  screens/
    customer/            Home, search, cart, checkout, tracking, history, account
    merchant/            Dashboard, orders, catalogue, schedule, earnings, settings
    delivery/            Jobs, earnings, account
supabase/
  schema.sql             Base schema
  002 … 010_*.sql        Ordered migrations (merchant, catalogue, location, tracking,
                         notifications, services, hardening, slots, auth & roles)
  functions/             Edge Functions (sms-hook, push-send, notification-cron)
```

## Getting started

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go on an Android phone. Push notifications and OTA updates need a real build:

```bash
eas build --profile development --platform android
```

### Backend setup (summary)

1. Create a Supabase project and run `supabase/schema.sql`, then each numbered migration in order.
2. Enable **Phone** auth and register the **Send SMS hook** pointing at the `sms-hook` function (`supabase functions deploy sms-hook --no-verify-jwt`).
3. Set the function secrets (`SEND_SMS_HOOK_SECRET`, `MSG91_AUTHKEY`, `MSG91_TEMPLATE_ID`, `DISPATCH_SECRET`). For testing without SMS credits, set `DEV_LOG_OTP=true` — and turn it off before real users arrive.
4. Put your project URL and anon key in `src/lib/supabase.ts`.

Detailed release notes live in the `KWIKO-0xx-NOTES.md` files.

## Roadmap

- Embedded map and road-distance ETA
- Online payments (UPI) alongside cash on delivery
- Customer-facing order cancellation (database support already in place)
- Persisted display/language settings
- Legal review of the merchant and delivery-partner terms before launch

## Author

Built by **Raghavendra Kothapalli** — B.Tech CS (AI/ML), Lovely Professional University.
[LinkedIn](https://www.linkedin.com/in/raghavendrakothapalli/) · [GitHub](https://github.com/RaghavendraKothapalli)

## License

MIT (see `LICENSE`).
