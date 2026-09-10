# Kwiko 004 — location, brand and touch-target pass

Ready to run. Follow the four steps at the bottom **in order** — step 1 is new
this time and the app will not start without it.

---

## What you asked for, and what changed

### 1. "logo are too small"
- The Kwiko mark is now 46px (was 38), with a shadow and a hairline ring so it
  sits *on* the header art instead of being absorbed into it.
- The merchant header shows the **Kwiko logo** now. It used to show a
  different little glyph per screen — a clipboard on Catalogue, a rupee on
  Earnings — which was redundant (the label underneath already says which
  screen you are on) and meant a shop owner using Kwiko all day never actually
  saw Kwiko anywhere.
- Account avatar 58 → 64.

A note on the logo file: `kwiko-logo.png` has **no transparency** — its rounded
corners are white pixels. The code clips it at a radius wider than the artwork's
own, so the white can never show. Worth knowing if you ever swap the file.

### 2. "edits pencil option also too small"
- The catalogue pencil is now a real 44dp button, and a proper button rather
  than a decorative icon inside the row. The row still opens the editor too.
- The Account pencil got the same treatment.
- Everything else that was under-sized came along: chips, steppers, the
  open/closed switch, address actions, ADD and the quantity controls on every
  product card. Where two controls sit side by side I grew them with padding
  instead of tap-margin, because margin wide enough to help would have started
  stealing taps from the neighbouring control.

### 3. "down section stickers or logo or small"
- Bottom nav icons 19 → 22px, and the inactive ones are brighter — they were
  at about 3:1 contrast, fine in a screenshot and not fine on a phone at
  arm's length in a market.
- Home category tile glyphs are now sized off the tile (~39px, was a flat 26),
  so the proportion holds on a small phone and a large one alike.
- Product card glyphs 34 → 46px and less faint. Banner icons 20 → 23px.
- Merchant catalogue rows now show each product's **own category glyph**
  instead of a generic box.

### 4. "add live location like location exact to extract info"
Built end to end:
- **Customers** tap "Use my current location" on the address form or at
  checkout. It fills in the address and drops a GPS pin.
- **The pin travels with the order.** It is snapshotted onto the order itself,
  not just read from the address — because the address stays editable after an
  order is placed, and an order already on its way must not silently change
  destination.
- **Merchants get a Navigate button** on the order detail that opens Maps at
  the customer's exact pin. This is the payoff: in a town where half the lanes
  have no name on any map, a typed address gets a rider to the area and a pin
  gets them to the door.
- **Merchants can pin their own shop** in Settings → Shop location.
- Home's "Delivering to" line now shows your **real** saved address. It was
  hardcoded to "Home · Kovvur" for every customer regardless of what they had
  saved — a delivery app printing a promise it had never checked.

The location code is built for how a phone actually behaves in a small town: it
never hangs (every call has a time limit), it tells apart "you said no" from
"location is switched off" from "no signal indoors" and says the right thing
for each, and it keeps the coordinates even when the address lookup fails —
because the coordinates are the half that actually gets a rider to your door.

---

## Bugs found and fixed along the way

Things the screenshots did not show:

- **Your open/closed switch was invisible when off.** The track sat at 1.2:1
  against the card and the knob was the *exact same colour* as the card behind
  it. That is the state you need to find it in to reopen the shop, or to put a
  sold-out item back on sale.
- **Checkout could hand a shop an order with a total and no items.** The line
  items were written without checking whether the write succeeded, so a failure
  left the shop an unfulfillable order while you got the success screen and an
  emptied cart — with no record anywhere of what you wanted. Now checked, and
  the order is rolled back so you can just try again.
- **A network blip told merchants their shop did not exist**, on a screen whose
  only button was "go back".
- **Several ways to end up with no default address**, each of which made
  checkout create a duplicate address row on every single order from then on.
- Failed loads showing "No shops yet" / "No addresses yet" to people who were
  simply offline.
- Account stats spinning forever after one failed request.
- Merchant order detail rendering a completely blank screen when its load
  failed.

---

## How this was checked

Types clean, and a static audit confirming all 471 translation keys, 57 icons,
every artwork reference and every asset path resolve. A real Android bundle
builds. The SQL was executed against a real PostgreSQL 16 database — it runs
clean, is safe to run more than once, its constraints reject bad coordinates,
and re-running it never overwrites a pin a shop owner has set.

The code then went through **five adversarial review rounds**. Rounds 2, 3 and
4 each found real bugs *in the previous round's fixes* — including one where my
own fix would have let a customer's saved GPS pin be permanently deleted by
typing a character and deleting it, and another where a fix meant to preserve a
pin would have kept it across a genuine move and pointed a rider 12 km at the
wrong town. Those are all closed.

**One known limitation, accepted deliberately:** if you edit a saved address by
adding or trimming text at either end, the pin is kept (you added a landmark,
you did not move house). Two different buildings on the same street that share
a long address tail could in principle keep a pin they should not. Tightening
the rule would break the case it is there for; the real answer later is to ask
"is this still the right spot?" when the address changes. Not a bug, a product
decision for another day.

---

## Run it — in this order

1. **`npm install`** in `E:\kovvur-app\kovvur-app`
   Required. This build adds `expo-location`, and Metro will not start without
   it. (`npx expo install expo-location` does the same job.)

2. **Run `supabase/004_location.sql`** in the Supabase SQL editor
   (Database → SQL editor → New query → paste → Run). Safe to run twice.

3. **Extract `kwiko-004.zip`** over `E:\kovvur-app\kovvur-app`, e.g. in
   PowerShell:
   `Expand-Archive -Path 'E:\kovvur-app\kwiko-004.zip' -DestinationPath 'E:\kovvur-app\kovvur-app' -Force`

4. **`npx expo start -c`**, then force-close Expo Go and reopen it.

Then: tap the location button on a new address, place an order, and open that
order in merchant mode — the Navigate button is the thing to try.
