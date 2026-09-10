-- ============================================================
-- Kwiko — migration 002: merchant app + account/profile support
--
-- Run this ONCE in Supabase -> SQL Editor -> New query -> Run.
-- Safe to run again: every statement is idempotent, so if you are
-- unsure whether it already ran, just run it again.
--
-- This replaces the earlier 002_merchant.sql (which was never run);
-- everything that file did is included below.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Offer pricing
-- ------------------------------------------------------------
-- `price` stays the price the customer actually pays. `mrp` is the
-- struck-through "was" price shown next to it. NULL mrp = no offer
-- running, which is why this is nullable rather than defaulted — an
-- offer is the exception, not the normal state of a product.
alter table products add column if not exists mrp numeric(10,2);

-- ------------------------------------------------------------
-- 2. Shop profile fields
-- ------------------------------------------------------------
-- Business hours are stored as plain 'HH:MM' text rather than `time`.
-- The app only ever displays them and compares them as strings, and
-- text sidesteps the timezone conversion Postgres applies to time
-- values — a shop that opens at 07:00 in Kovvur should read 07:00 to
-- everyone, not shift with the server's zone.
alter table shops add column if not exists opens_at text default '07:00';
alter table shops add column if not exists closes_at text default '22:00';
alter table shops add column if not exists tagline text;

-- ------------------------------------------------------------
-- 3. Row Level Security
-- ------------------------------------------------------------
-- The original policies only let anyone read shops that were open and
-- products that were in stock. That is right for customers but wrong
-- for merchants: a shop owner has to see their own shop while it is
-- closed, and see (and restock) products that are out of stock —
-- otherwise an item vanishes the moment they toggle it off and they can
-- never turn it back on.
--
-- TESTING PHASE: real merchant/customer login does not exist yet, so the
-- app's anon key needs direct access and these policies stay permissive.
-- Before real shops are onboarded, replace `using (true)` with checks
-- against the logged-in user (e.g. shops.owner_phone = auth.jwt() ->>
-- 'phone'), otherwise any client could edit any shop's catalogue.

alter table customers            enable row level security;
alter table addresses            enable row level security;
alter table shops                enable row level security;
alter table products             enable row level security;
alter table categories           enable row level security;
alter table orders               enable row level security;
alter table order_items          enable row level security;
alter table order_status_history enable row level security;
alter table reviews              enable row level security;

drop policy if exists "Public can view approved open shops" on shops;
drop policy if exists "Public can view available products" on products;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'customers','addresses','shops','products','categories',
    'orders','order_items','order_status_history','reviews'
  ]
  loop
    execute format('drop policy if exists "App full access" on %I', tbl);
    execute format(
      'create policy "App full access" on %I for all using (true) with check (true)', tbl
    );
  end loop;
end $$;

-- ------------------------------------------------------------
-- 4. Realtime
-- ------------------------------------------------------------
-- Three screens subscribe to `orders`: the merchant dashboard, the
-- merchant order list, and the customer's tracking screen. None of them
-- receive anything until the table is added to Supabase's realtime
-- publication — new tables are not replicated by default, and the
-- subscription fails silently rather than erroring, which is exactly the
-- kind of bug that only shows up when a real customer is watching their
-- order not move.
do $$
begin
  alter publication supabase_realtime add table orders;
exception
  when duplicate_object then null;  -- already added, nothing to do
end $$;

-- ------------------------------------------------------------
-- 5. Helpful indexes
-- ------------------------------------------------------------
create index if not exists orders_shop_created_idx on orders (shop_id, created_at desc);
create index if not exists products_shop_idx       on products (shop_id);
create index if not exists addresses_customer_idx  on addresses (customer_id);
create index if not exists reviews_shop_idx        on reviews (shop_id);

-- A customer can only review a given order once. Without this, tapping
-- "submit" twice on a slow connection writes two rows and the shop's
-- average rating quietly counts that customer twice.
create unique index if not exists reviews_order_uniq on reviews (order_id);
