-- ============================================================================
-- Kwiko 004 — location
--
-- Adds a GPS pin to the three things that have a physical place in the world:
-- a customer's saved address, a shop, and the order in flight between them.
--
-- Run this whole file once in the Supabase SQL editor (Database → SQL editor →
-- New query → paste → Run). It is safe to run again: every statement is
-- guarded, nothing is deleted, and no existing value is overwritten.
--
-- WHY THE ORDER CARRIES ITS OWN COPY
-- ----------------------------------
-- orders.delivery_lat/lng duplicate what addresses.lat/lng already hold, and
-- that is deliberate. The address row stays editable after an order is placed
-- — checkout itself writes to it — so an order that only pointed at the
-- address would silently change destination if the customer edited that
-- address while the order was on its way. This is the same reasoning that put
-- product_name_snapshot on order_items.
--
-- WHY A PAIRED CHECK
-- ------------------
-- A latitude with a null longitude is not half a location, it is a broken one,
-- and it would pass any constraint that inspects a single column. The paired
-- check makes "both or neither" a rule the database enforces rather than a
-- convention the app is trusted to keep.
--
-- TO UNDO (only if you really want the columns gone — this DISCARDS every pin
-- your customers have captured, and cannot be reversed):
--   alter table addresses drop column if exists lat, drop column if exists lng,
--     drop column if exists geo_accuracy_m, drop column if exists geo_source,
--     drop column if exists geo_updated_at;
--   alter table orders drop column if exists delivery_lat,
--     drop column if exists delivery_lng;
--   alter table shops drop column if exists lat, drop column if exists lng;
-- Dropping a column drops its constraints with it, so nothing else is needed.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Customer addresses
-- ---------------------------------------------------------------------------
alter table addresses add column if not exists lat             double precision;
alter table addresses add column if not exists lng             double precision;
-- Radius of 68% confidence in metres, as the handset reported it. Kept so the
-- app can tell a 6-metre fix from a 2-kilometre cell-tower guess, and so a
-- future version can ask someone to re-capture a bad one.
alter table addresses add column if not exists geo_accuracy_m  double precision;
-- 'gps' when captured from the device. Left null on rows saved by hand, so a
-- pin's provenance is never guessed at.
alter table addresses add column if not exists geo_source      text;
alter table addresses add column if not exists geo_updated_at  timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Orders — the snapshot the shop actually navigates to
-- ---------------------------------------------------------------------------
alter table orders add column if not exists delivery_lat double precision;
alter table orders add column if not exists delivery_lng double precision;

-- ---------------------------------------------------------------------------
-- 3. Shops — pinned by the owner from the handset, standing in the shop
-- ---------------------------------------------------------------------------
alter table shops add column if not exists lat double precision;
alter table shops add column if not exists lng double precision;

-- ---------------------------------------------------------------------------
-- 4. Constraints
--
-- Postgres has no ADD CONSTRAINT IF NOT EXISTS, so each one is guarded by a
-- catalog lookup. Without the guard a second run of this file would abort on
-- "constraint already exists" — and because the Supabase editor runs the whole
-- script as one transaction, that single error would roll back everything
-- above it too.
--
-- Every check is written to pass when the columns are null, so none of them
-- can fail against rows that already exist.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'addresses_geo_range_chk'
  ) then
    alter table addresses add constraint addresses_geo_range_chk check (
      (lat is null or (lat >= -90  and lat <= 90)) and
      (lng is null or (lng >= -180 and lng <= 180))
    );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'addresses_geo_pair_chk'
  ) then
    alter table addresses add constraint addresses_geo_pair_chk check (
      (lat is null) = (lng is null)
    );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'addresses_geo_source_chk'
  ) then
    alter table addresses add constraint addresses_geo_source_chk check (
      geo_source is null or geo_source in ('gps', 'manual')
    );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'orders_delivery_geo_range_chk'
  ) then
    alter table orders add constraint orders_delivery_geo_range_chk check (
      (delivery_lat is null or (delivery_lat >= -90  and delivery_lat <= 90)) and
      (delivery_lng is null or (delivery_lng >= -180 and delivery_lng <= 180))
    );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'orders_delivery_geo_pair_chk'
  ) then
    alter table orders add constraint orders_delivery_geo_pair_chk check (
      (delivery_lat is null) = (delivery_lng is null)
    );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'shops_geo_range_chk'
  ) then
    alter table shops add constraint shops_geo_range_chk check (
      (lat is null or (lat >= -90  and lat <= 90)) and
      (lng is null or (lng >= -180 and lng <= 180))
    );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'shops_geo_pair_chk'
  ) then
    alter table shops add constraint shops_geo_pair_chk check (
      (lat is null) = (lng is null)
    );
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Backfill the demo shops seeded by 003 with their real Kovvur positions.
--
-- Guarded on `lat is null` so it can never overwrite a pin the owner has since
-- captured from their own handset, and matched on owner_phone because that is
-- what 003 used as the seed shops' conflict key. Shops you added yourself are
-- untouched — their owners pin them from Settings → Shop location.
--
-- These are approximate town-centre positions for the three seeded demos, good
-- enough to prove the Navigate button end to end. They are not surveyed.
-- ---------------------------------------------------------------------------
update shops set lat = 17.01050, lng = 81.72420
  where owner_phone = '+919000000101' and lat is null;   -- Kovvur Chicken & Mutton Center
update shops set lat = 17.00610, lng = 81.73180
  where owner_phone = '+919000000102' and lat is null;   -- Godavari Fish Market
update shops set lat = 17.01280, lng = 81.72760
  where owner_phone = '+919000000103' and lat is null;   -- Sri Annapurna Tiffins & Meals

-- ---------------------------------------------------------------------------
-- Done. Check it landed:
--   select column_name from information_schema.columns
--    where table_name = 'addresses' and column_name like 'geo%' or column_name in ('lat','lng');
--   select name, lat, lng from shops order by name;
-- ---------------------------------------------------------------------------
