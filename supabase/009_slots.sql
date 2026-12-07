-- Kwiko 009 — bookable slot capacity
--
-- Run this whole file once in the Supabase SQL editor. It is additive and
-- guarded throughout, so it is safe to run again.
--
-- WHAT THIS FIXES
-- ---------------
-- 007 gave services a scheduled_for column and the app a slot picker, and
-- between them they let a customer say when they want somebody to come. What
-- neither of them did was let the provider say NO.
--
-- The picker draws a "Full" state. Until this migration nothing could ever
-- trigger it: availability was decided purely by the two-hour lead time, so
-- twenty households could all book the 8–11 window on the same Tuesday and
-- the one cleaner who works there would find out on Tuesday. For a delivery
-- app that would be an inconvenience. For a service business it is the whole
-- product: the thing being sold is a person's time, and time is the one
-- inventory that genuinely runs out.
--
-- WHY PER SHOP RATHER THAN ONE NUMBER FOR THE TOWN
-- ------------------------------------------------
-- Because the honest number is different for every provider and only they
-- know it. Kovvur Home Care running four staff can take four cleanings in a
-- morning; a plumber working alone can take one. A single app-wide constant
-- is wrong for both of them, and wrong in the expensive direction for the
-- plumber — it sells work he cannot do, and the customer he stands up is the
-- one who tells everybody.

-- ---------------------------------------------------------------------------
-- 1. How many jobs this provider can run in one time window
--
-- Default 2 rather than 1: a brand-new provider signing up has not seen this
-- setting yet, and a silent default of 1 would quietly halve the bookings of
-- somebody who never opened Settings. 2 is the smallest number that is not
-- obviously wrong for a two-person outfit, which is what most of these are.
--
-- The upper bound exists to catch a typo, not to express a policy: nobody in
-- this town is running fifty simultaneous house cleanings, and a fat-fingered
-- 200 in the settings box should fail loudly rather than silently sell two
-- hundred slots.
-- ---------------------------------------------------------------------------

alter table shops add column if not exists slot_capacity int not null default 2;

alter table shops drop constraint if exists shops_slot_capacity_check;
alter table shops add constraint shops_slot_capacity_check
  check (slot_capacity between 1 and 50);

-- ---------------------------------------------------------------------------
-- 2. The index the booking screens actually read through
--
-- Two queries hang off this, and both ask the same shape of question:
--
--   the customer's picker  "how many live bookings does this shop already
--                           have between now and seven days out?"
--   the merchant schedule  "what am I doing tomorrow?"
--
-- Both filter by shop, both restrict scheduled_for to a range, and both want
-- it in time order. 007 already created an index on (shop_id, scheduled_for)
-- for exactly this — it is re-stated here with `if not exists` so this file
-- stands alone if 009 is ever run against a database where 007's index was
-- dropped or never applied.
-- ---------------------------------------------------------------------------

create index if not exists idx_orders_scheduled on orders (shop_id, scheduled_for)
  where scheduled_for is not null;

-- ---------------------------------------------------------------------------
-- 3. Check your own work
--
-- Every services shop and what it is currently willing to take on:
--
--   select name, slot_capacity
--     from shops
--    where category = 'services'
--    order by name;
--
-- And what is actually booked, by day and window — the same tally the app
-- computes on the client, so if the two ever disagree this is the truth:
--
--   select shop_id,
--          date_trunc('day', scheduled_for) as day,
--          extract(hour from scheduled_for) as slot_hour,
--          count(*) as booked
--     from orders
--    where scheduled_for is not null
--      and status <> 'cancelled'
--      and scheduled_for >= now()
--    group by 1, 2, 3
--    order by 2, 3;
-- ---------------------------------------------------------------------------
