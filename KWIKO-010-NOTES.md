# Kwiko 010 — real login, three roles, delivery partners

This release replaces the fake login with real phone-OTP authentication, gives
the app three separate faces (customer, shop, delivery partner), adds terms and
conditions with a recorded acceptance, and builds the delivery partner side
including live location sharing and an arrival estimate for the customer.

**The database migration and the app release go together.** Run 010 against the
database and the old app stops working, correctly — it has no session. Install
the new app against the old database and login works but every query comes back
empty. Ship both or neither.

---

## Do these in order

### 1. Install the one new package

```
npx expo install @react-native-async-storage/async-storage
```

Without it the Supabase client has nowhere to keep a session and everybody is
signed out every time the app is killed. `package.json` already lists it.

### 2. Run the migration

Open the Supabase SQL Editor and run `supabase/010_auth_roles.sql` in full.
It is idempotent — running it twice does nothing the second time.

It was tested by applying every migration from `schema.sql` through 010 to a
clean PostgreSQL 16 database, then exercising the policies as four different
signed-in people. Section 10 of the file has self-check queries; run them.

### 3. Turn on phone auth

Dashboard → **Authentication → Providers → Phone** → enable.

### 4. Deploy the SMS hook

```
supabase functions deploy sms-hook --no-verify-jwt
```

`--no-verify-jwt` matters: Supabase calls this hook *before* anyone is signed
in, so there is no JWT to verify. The request is authenticated by a webhook
signature instead, which the function checks and will not skip.

### 5. Point Supabase at it

Dashboard → **Authentication → Hooks → Send SMS hook** → enable, set the URI to
your project's `sms-hook` function. Supabase shows a signing secret that looks
like `v1,whsec_…`. Copy it.

### 6. Set the function's secrets

Dashboard → **Edge Functions → sms-hook → Secrets**:

| Name | Value |
|---|---|
| `SEND_SMS_HOOK_SECRET` | the `v1,whsec_…` value from step 5 |
| `MSG91_AUTHKEY` | MSG91 dashboard → API → Auth key |
| `MSG91_TEMPLATE_ID` | your approved DLT flow/template id |
| `MSG91_OTP_VAR` | optional — the variable name inside that template. Defaults to `otp`; set it to `var1` if that is what MSG91 named it. |

### 7. Build

The app has never been compiled. This release adds no native modules, so it
still runs in Expo Go — but push notifications and OTA updates need a real
build, and you need one anyway:

```
npm install
eas build --profile development --platform android
```

---

## Testing login before MSG91 is funded

Set `DEV_LOG_OTP=true` in the sms-hook function's secrets. The code is written
to the function's logs instead of being sent, so you can walk the whole login
flow with no SMS credits and no DLT approval.

**Turn it off before a real customer installs the app.** With it on, anyone who
can read your function logs can sign in as anybody.

---

## Making somebody a merchant or a delivery partner

There is no admin screen, and for the first handful of people there does not
need to be — you are recruiting them in person.

**A merchant.** Put their phone number on their shop row:

```sql
update shops set owner_phone = '+919876543210' where name = 'Their Shop';
```

Next time they open the app they are a merchant. If they have never used Kwiko,
they sign in once as a customer and the trigger claims the shop for them
automatically.

**A delivery partner.** Two things, and the second is what actually grants it:

```sql
insert into riders (phone, full_name, vehicle_type, status, approved_at)
values ('+919876543210', 'Their Name', 'bike', 'approved', now())
on conflict (phone) do update
  set status = 'approved', approved_at = now();
```

**Suspending somebody** is the same mechanism pointed backwards — set
`riders.status = 'suspended'`, or clear `shops.owner_phone`. On their next app
launch they are an ordinary customer again.

**The application queue**, for people who applied in-app:

```sql
select created_at, kind, full_name, phone, shop_name, vehicle_type
  from role_applications where status = 'pending' order by created_at;
```

Approving an application means doing one of the two things above. Writing
`status = 'approved'` on the application row by itself grants nothing — that is
deliberate: a table users can insert into must never be the table that decides
what they are allowed to do.

---

## How a role change reaches the phone

Nothing is pushed. `AuthContext` re-asks the database who this person is every
time the app comes to the foreground, and `App.tsx` renders a different
navigator when the answer changes. So: you approve them, they open the app,
they are a merchant. No logout, no reinstall.

A push notification saying "you're approved" is a nice touch if you want one —
the notification is what makes them open the app, and opening the app is what
runs the check.

---

## What changed in the app

**Login.** One screen for all three roles. There is no role picker and there
must never be one — the database decides, from the verified phone number.

**`RoleSelectScreen.tsx` is deleted.** It carried a free-text shop-id box that
opened full merchant mode for any shop in town. Delete the file from your copy
too if it is still there; nothing imports it.

**"Skip login" is gone.** It signed you in as any number you typed.

**Terms.** Full text for each role in English and Telugu, a tick-box on login,
and a forced acceptance screen when somebody's role changes — a customer who
becomes a merchant is shown the merchant terms before reaching the merchant
app. Acceptances are recorded with the version and the language.

**Delivery partner app.** Online/offline, a job queue, accept → picked up →
delivered, directions, tap-to-call, and earnings split into delivery pay
(theirs) versus cash collected (the shop's). Location is shared only while a
job is in hand, stops the moment it is delivered, and is stored as one
overwritten row per partner — where somebody is, never where they have been.

**Customer tracking.** Once a partner takes the job the customer sees who has
it, how far away they are, a minutes estimate, and a progress track with the
partner at their true position. A stale position says so rather than pretending
to be current.

---

## Two things I decided, that you should know about

**No embedded map.** `react-native-maps` is a native module — it would stop the
app running in Expo Go entirely and needs a Google Maps API key wired through
the Android manifest before it renders anything but a grey square. Instead the
card gives exact distance, an arrival estimate, a progress track, and a button
that opens the partner's live position in whatever map app the phone already
has. If you want a real embedded map later it is one package, one API key, and
this card's data layer is already what it would draw from.

**The ETA is computed locally**, from straight-line distance × 1.3 at 20 km/h
plus two minutes for the handover. Google's Directions API would give a road
distance with live traffic and bill you per request — on a screen that
refreshes while somebody watches it. Revisit if you ever serve across the river,
where the straight line and the road genuinely diverge.

---

## Still open

- **The terms are not lawyer-reviewed.** They are specific and honest about how
  Kwiko actually works, which is more than most small apps ship with, but the
  merchant and delivery sets create commercial relationships and touch other
  people's income. Worth an hour with a local advocate.
- **Settings still do not persist** across restarts (language, text size).
  AsyncStorage is now in the project, so this is a small job whenever you want it.
- **Background location is off.** A partner who switches apps stops
  broadcasting and the customer's card goes stale rather than breaking. Turning
  it on is a Play Store review conversation; only worth it if partners actually
  report it as a problem.
- **Order cancellation** has database support (`cancelled_by`, `cancel_reason`,
  and a guard that only allows it before the shop starts) but no customer-facing
  button yet.
