-- Kwiko 009 — home services (housekeeping) vertical
--
-- Run this whole file once in the Supabase SQL Editor. It is idempotent:
-- re-running it will not duplicate a shop, revert a price you edited in
-- merchant mode, or drop anything.
--
-- WHAT THIS ADDS, and the one design decision behind all of it.
--
-- A service is sold exactly like a product: it has a name, a price, a struck
-- MRP, a unit ("per pair", "2 BHK"), a photo and an availability flag. So it
-- lives in `products`, under a shop of category 'services', and the entire
-- existing machine — the cart, checkout, orders, order_items, the merchant
-- catalogue screen, push notifications, the tracking stepper — works on it
-- untouched. Building a parallel `services`/`bookings` pair of tables would
-- have meant reimplementing all of that a second time, and then maintaining
-- two of everything forever.
--
-- Exactly two things about a service are genuinely not product-shaped, and
-- each gets exactly one column:
--
--   products.duration_minutes  — how long the job takes. A grocery has a
--                                delivery time; a service has a duration, and
--                                they are different facts. A customer booking
--                                a deep clean needs to know whether to plan
--                                for one hour or five.
--
--   orders.scheduled_for       — when the customer wants it. This is the real
--                                difference between the two verticals: a bag
--                                of onions arrives as fast as possible, and a
--                                house cleaning arrives when somebody is home.
--                                "Arriving in 20 minutes" is the wrong promise
--                                for a service and the right one for onions.
--
-- Both are NULLABLE, and both are null for every existing row. Nothing in the
-- grocery, meat or food verticals changes.

-- ---------------------------------------------------------------------------
-- 1. Let shops be service providers
-- ---------------------------------------------------------------------------

alter table shops drop constraint if exists shops_category_check;
alter table shops add constraint shops_category_check
  check (category in ('grocery', 'food', 'meat', 'medicine', 'fruit_juice', 'services'));

-- ---------------------------------------------------------------------------
-- 2. Service category slugs
--
-- These match src/lib/catalog.ts exactly. Adding a category means editing
-- both, same as every other vertical.
-- ---------------------------------------------------------------------------

alter table products drop constraint if exists products_category_check;
alter table products add constraint products_category_check
  check (category is null or category in (
    -- grocery
    'veg', 'staples', 'oil', 'dairy', 'snacks', 'homecare',
    -- meat & fish
    'chicken', 'mutton', 'fish', 'prawns', 'crab', 'eggs', 'dryfish',
    -- food
    'biryani', 'tiffins', 'curries', 'fastfood', 'sweets', 'bakery', 'drinks',
    -- medicine
    'medicine',
    -- home services: cleaning
    'cleaning', 'bathroom', 'kitchen', 'sofa',
    -- home services: care
    'shoecare', 'laundry',
    -- home services: repair
    'plumbing', 'electrical', 'appliance', 'painting', 'carpentry',
    -- home services: utility and outdoor
    'pest', 'watertank', 'vehicle'
  ));

-- ---------------------------------------------------------------------------
-- 3. The two new columns
-- ---------------------------------------------------------------------------

alter table products add column if not exists duration_minutes integer;
alter table products drop constraint if exists products_duration_check;
alter table products add constraint products_duration_check
  check (duration_minutes is null or (duration_minutes > 0 and duration_minutes <= 1440));

alter table orders add column if not exists scheduled_for timestamptz;

-- A shop's own diary. Every service order for a given provider on a given day
-- is read together when the merchant opens their orders screen, and a
-- customer's "what's still coming" query filters on the same pair.
create index if not exists idx_orders_scheduled on orders (shop_id, scheduled_for)
  where scheduled_for is not null;

-- ---------------------------------------------------------------------------
-- 4. Two seed providers
--
-- Split the way the trade actually splits in a town this size: one firm that
-- cleans, one that repairs. A single "we do everything" shop would have been
-- less work here and would have taught the app the wrong shape — when you
-- sign real providers they will specialise, and the catalogue has to hold
-- two of them side by side from day one.
--
-- delivery_minutes is deliberately NULL on both. A service does not have a
-- delivery time, it has a scheduled slot and a duration, and leaving a
-- plausible-looking 30 in this column would have put "Delivery in ~30 min"
-- under a house-painting job.
--
-- The column was created NOT NULL back in 002_upgrade.sql, before services
-- existed as a vertical, so it has to be relaxed before a NULL can land in
-- it here. Delivery-based shops (grocery/meat/food) still always get a real
-- number from the app's own shop-signup screen — this only stops the
-- database from refusing the value services shops correctly have none of.
-- ---------------------------------------------------------------------------

alter table shops alter column delivery_minutes drop not null;

insert into shops (owner_phone, name, category, address, tagline,
                   is_approved, is_open, opens_at, closes_at,
                   commission_rate, delivery_minutes)
values
  ('+919000000201', 'Kovvur Home Care', 'services',
   'Bus Stand Road, Kovvur', 'Cleaning, laundry and shoe care — at your door',
   true, true, '07:00', '20:00', 12.00, null),
  ('+919000000202', 'Godavari Home Repairs', 'services',
   'Main Road, Kovvur', 'Plumbing, wiring, appliances and paint',
   true, true, '08:00', '20:00', 12.00, null)
on conflict (owner_phone) do nothing;

-- ---------------------------------------------------------------------------
-- 5. The catalogue
--
-- `image_url` is left NULL on every row ON PURPOSE. The app falls back to the
-- generated illustration for the category, so nothing looks broken or empty
-- before there is photography. When you have real photos — and for a local
-- services business your own photos of your own people will beat any stock
-- image for trust — set image_url on the row and it appears immediately, with
-- no app change:
--
--     update products set image_url = 'https://…' where name = 'Sofa shampoo';
--
-- Prices are pitched for Kovvur, not for Hyderabad. Change them freely in
-- merchant mode; the `on conflict do nothing` below means a re-run of this
-- file will never reset one.
-- ---------------------------------------------------------------------------

-- Not a real unique constraint on (shop_id, name) in the base schema, so the
-- guard is a NOT EXISTS rather than ON CONFLICT. Same effect: this file tops a
-- catalogue up and never overwrites it.
insert into products (shop_id, name, description, price, mrp, unit,
                      category, duration_minutes, is_veg, is_available)
select s.id, v.name, v.descr, v.price, v.mrp, v.unit,
       v.category, v.mins, true, true
  from shops s,
  (values
    -- ---- Full home cleaning ----
    ('1 BHK full home cleaning', 'Floors, windows, fans, bathrooms and kitchen — the whole house in one visit.',
     899, 1099, '1 BHK', 'cleaning', 180),
    ('2 BHK full home cleaning', 'Every room, both bathrooms and the kitchen, top to bottom.',
     1299, 1599, '2 BHK', 'cleaning', 240),
    ('3 BHK full home cleaning', 'A full day team clean for a larger house.',
     1799, 2199, '3 BHK', 'cleaning', 300),
    ('Single room deep clean', 'One room — floor, walls, fan, windows and furniture moved and cleaned under.',
     449, 549, 'per room', 'cleaning', 90),
    ('Move-in / move-out clean', 'An empty-house clean before you move in or hand the keys back.',
     1499, 1899, 'per house', 'cleaning', 300),

    -- ---- Bathroom ----
    ('Bathroom deep clean', 'Tiles, taps, commode and drains scrubbed and disinfected.',
     399, 499, 'per bathroom', 'bathroom', 60),
    ('Two bathrooms deep clean', 'Both bathrooms in one visit, at a lower rate than booking twice.',
     699, 899, '2 bathrooms', 'bathroom', 110),
    ('Hard water stain removal', 'For taps, glass and tiles that regular cleaning will not shift.',
     549, 699, 'per bathroom', 'bathroom', 90),

    -- ---- Kitchen ----
    ('Kitchen deep clean', 'Slabs, tiles, sink, cupboard fronts and behind the appliances.',
     699, 899, 'per kitchen', 'kitchen', 120),
    ('Chimney and stove clean', 'Degreasing for the chimney filters, hood and burners.',
     499, 649, 'per chimney', 'kitchen', 75),
    ('Fridge deep clean', 'Inside and out, shelves removed and washed, seals cleaned.',
     349, 449, 'per fridge', 'kitchen', 60),

    -- ---- Sofa, carpet, mattress ----
    ('Sofa shampoo', 'Wet shampoo and vacuum extraction, priced per seat.',
     199, 249, 'per seat', 'sofa', 30),
    ('Mattress deep clean', 'Dust extraction and sanitising for a single or double mattress.',
     399, 499, 'per mattress', 'sofa', 45),
    ('Carpet shampoo', 'Shampooed, extracted and left to dry.',
     349, 449, 'per carpet', 'sofa', 45),

    -- ---- Shoe care ----
    ('Shoe cleaning and polish', 'Cleaned, conditioned and polished. Picked up and returned.',
     149, 199, 'per pair', 'shoecare', 30),
    ('Sneaker deep clean', 'Midsole, upper and laces — for white sneakers that have stopped being white.',
     249, 329, 'per pair', 'shoecare', 45),
    ('Leather shoe restoration', 'Deep conditioning, colour touch-up and a full polish for good leather.',
     399, 499, 'per pair', 'shoecare', 60),
    ('Shoe care — 3 pairs', 'Three pairs cleaned and polished together.',
     379, 499, '3 pairs', 'shoecare', 75),

    -- ---- Laundry ----
    ('Wash and fold', 'Machine washed, dried and folded. Priced by weight.',
     79, 99, 'per kg', 'laundry', 1440),
    ('Wash and iron', 'Washed, dried and pressed.',
     99, 129, 'per kg', 'laundry', 1440),
    ('Ironing only', 'Pressed and hung, priced per garment.',
     12, 15, 'per piece', 'laundry', 1440),
    ('Curtain wash', 'Taken down, washed, dried and rehung.',
     149, 199, 'per curtain', 'laundry', 1440),

    -- ---- Pest control ----
    ('General pest control — 1 BHK', 'Cockroaches, ants and general crawling insects.',
     899, 1099, '1 BHK', 'pest', 90),
    ('General pest control — 2 BHK', 'Full treatment for a two-bedroom house.',
     1199, 1499, '2 BHK', 'pest', 120),
    ('Cockroach gel treatment', 'Odourless gel for the kitchen and bathrooms. Safe with children at home.',
     599, 749, 'per home', 'pest', 60),
    ('Termite treatment', 'Drill-and-fill treatment with a one year guarantee.',
     2499, 2999, 'per home', 'pest', 240),
    ('Mosquito fogging', 'Indoor and around the compound.',
     699, 899, 'per home', 'pest', 45),

    -- ---- Water tank ----
    ('Water tank cleaning — up to 1000 L', 'Drained, scrubbed, disinfected and refilled.',
     599, 749, 'up to 1000 L', 'watertank', 90),
    ('Water tank cleaning — 1000 to 2000 L', 'For a larger overhead or sump tank.',
     899, 1099, '1000 to 2000 L', 'watertank', 120),
    ('Sump and overhead together', 'Both tanks cleaned in one visit.',
     1299, 1599, 'per house', 'watertank', 180),

    -- ---- Vehicle ----
    ('Bike wash', 'Foam wash, chain clean and dry, at your door.',
     149, 199, 'per bike', 'vehicle', 30),
    ('Car wash — exterior', 'Foam wash, wheels and a dry finish.',
     349, 449, 'per car', 'vehicle', 45),
    ('Car deep clean — inside and out', 'Exterior wash plus vacuum, dashboard and seat cleaning.',
     899, 1099, 'per car', 'vehicle', 120)
  ) as v(name, descr, price, mrp, unit, category, mins)
 where s.owner_phone = '+919000000201'
   and not exists (
     select 1 from products p where p.shop_id = s.id and p.name = v.name
   );

insert into products (shop_id, name, description, price, mrp, unit,
                      category, duration_minutes, is_veg, is_available)
select s.id, v.name, v.descr, v.price, v.mrp, v.unit,
       v.category, v.mins, true, true
  from shops s,
  (values
    -- ---- Plumbing ----
    ('Plumber visit and inspection', 'A plumber comes, finds the problem and quotes before any work starts.',
     149, 199, 'per visit', 'plumbing', 30),
    ('Tap repair or replacement', 'Washer change, or fitting a tap you have already bought.',
     199, 249, 'per tap', 'plumbing', 45),
    ('Blocked drain clearing', 'Kitchen sink, bathroom or floor drain.',
     399, 499, 'per drain', 'plumbing', 60),
    ('Water leak repair', 'Tracing and fixing a leaking pipe or joint.',
     499, 649, 'per leak', 'plumbing', 90),
    ('Motor or pump repair', 'Water pump not lifting, running dry or tripping.',
     599, 749, 'per motor', 'plumbing', 90),

    -- ---- Electrical ----
    ('Electrician visit', 'Inspection and a quote before any work starts.',
     149, 199, 'per visit', 'electrical', 30),
    ('Switch or socket repair', 'Replacing a dead switch, socket or a burnt point.',
     149, 199, 'per point', 'electrical', 30),
    ('Fan installation', 'Ceiling or wall fan fitted and tested.',
     299, 379, 'per fan', 'electrical', 45),
    ('Light or tube fitting', 'New light fitted, old one taken down.',
     199, 249, 'per light', 'electrical', 30),
    ('House wiring check', 'A full check of the board, earthing and points.',
     449, 549, 'per visit', 'electrical', 90),
    ('Inverter installation', 'Inverter and battery connected and tested.',
     699, 899, 'per inverter', 'electrical', 120),

    -- ---- Appliance repair ----
    ('Washing machine service', 'General service, drain clean and a fault check.',
     499, 649, 'per machine', 'appliance', 90),
    ('Refrigerator service', 'Gas check, coil clean and cooling test.',
     499, 649, 'per fridge', 'appliance', 90),
    ('AC service', 'Filter and coil clean, gas pressure check.',
     599, 749, 'per AC', 'appliance', 90),
    ('Geyser repair', 'Element, thermostat and leak check.',
     399, 499, 'per geyser', 'appliance', 60),
    ('Mixer or grinder repair', 'Motor, coupler and switch.',
     249, 329, 'per unit', 'appliance', 45),

    -- ---- Painting ----
    ('Single room painting', 'Walls and ceiling, two coats, including putty touch-up. Paint billed separately.',
     2499, 2999, 'per room', 'painting', 480),
    ('2 BHK full house painting', 'Whole house, two coats. Paint billed separately.',
     12999, 15999, '2 BHK', 'painting', 1440),
    ('Wall crack and putty repair', 'Filling, sanding and priming before paint.',
     799, 999, 'per wall', 'painting', 180),
    ('Wood polish', 'Doors, windows or furniture re-polished.',
     899, 1099, 'per door', 'painting', 240),

    -- ---- Carpentry ----
    ('Carpenter visit', 'Inspection and a quote before any work starts.',
     149, 199, 'per visit', 'carpentry', 30),
    ('Furniture repair', 'Loose joints, broken legs, drawer runners and hinges.',
     349, 449, 'per visit', 'carpentry', 60),
    ('Door or lock fitting', 'New lock, handle or a door rehung.',
     299, 379, 'per door', 'carpentry', 60),
    ('Cupboard or shelf fitting', 'Wall-mounted shelves or a cupboard assembled and fixed.',
     449, 549, 'per unit', 'carpentry', 90),
    ('Curtain rod fitting', 'Measured, drilled and mounted.',
     199, 249, 'per rod', 'carpentry', 30)
  ) as v(name, descr, price, mrp, unit, category, mins)
 where s.owner_phone = '+919000000202'
   and not exists (
     select 1 from products p where p.shop_id = s.id and p.name = v.name
   );
