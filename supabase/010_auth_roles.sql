-- Kwiko 010 — real identity, three roles, and row-level security that means it
--
-- Run this whole file once in the Supabase SQL Editor, AFTER 009. It is
-- idempotent: running it again changes nothing.
--
-- ===========================================================================
-- READ THIS BEFORE YOU RUN IT
-- ===========================================================================
--
-- 008_hardening.sql ends with a promise: that one day there would be a real
-- authenticated person to compare a row against, and that on that day the
-- `using (true)` policies would be replaced with policies that actually say
-- "this row belongs to you". This is that file.
--
-- Until now every policy in this database allowed everything, because
-- loginAs() held a customer id in JavaScript memory and never created a
-- Supabase Auth session — so auth.uid() was null on every request the app
-- made, and a policy comparing against it would have locked out every user
-- including the legitimate ones. The anon key ships inside the APK and takes
-- about a minute to extract, so in practice the database has been readable
-- and writable by anyone who bothered. That ends here.
--
-- WHAT CHANGES, IN ORDER OF HOW MUCH IT MATTERS
--
--   1. Identity. A person is now an auth.users row, created by verifying an
--      OTP sent to their phone. Everything else — their customer profile,
--      the shop they own, the delivery bag they carry — hangs off that one
--      verified phone number.
--
--   2. Roles are looked up, never declared. The app does not tell the
--      database who it is. The database works it out from auth.uid(), every
--      single request, using the three functions in section 3. A modified
--      APK claiming to be a merchant gets exactly nowhere, because the claim
--      is never consulted.
--
--   3. Policies. Section 7 rewrites every policy in the database against
--      those functions. A customer sees their own orders. A shop sees orders
--      placed with that shop. A delivery partner sees the job in their hand
--      and the queue they may take from. Nobody sees anybody else's phone
--      number or address unless they are currently delivering to it.
--
-- ORDER OF OPERATIONS WHEN YOU DEPLOY
--
--   This migration and the app release go together. Run this against the
--   database and the OLD app stops working — correctly, because the old app
--   has no session. Run the new app against the OLD database and login
--   succeeds but every query returns nothing. Ship both, or neither.
--
--   Before running it, enable Phone auth: Authentication → Providers → Phone
--   → on, and set the Send SMS hook to the sms-hook Edge Function (see
--   supabase/functions/sms-hook/index.ts). Without the hook, Supabase has no
--   way to deliver the code and login fails at the first step.
--
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Phone numbers, compared honestly
--
-- Three parts of this system spell the same phone number three ways:
--
--     customers.phone     '+919876543210'   — what the app has always written
--     auth.users.phone    '919876543210'    — Supabase strips the plus
--     shops.owner_phone   '9876543210'      — whatever got typed on onboarding
--
-- Every one of those is the same human being, and an identity system that
-- cannot see that will hand a returning merchant a blank customer account and
-- lose their shop. So nothing in this file ever compares phone numbers as
-- text. It compares the last ten digits, which in India is the number itself
-- with the country code and punctuation stripped off.
-- ---------------------------------------------------------------------------

create or replace function public.kwiko_digits(raw text)
returns text
language sql
immutable
as $$
  select right(regexp_replace(coalesce(raw, ''), '[^0-9]', '', 'g'), 10)
$$;

comment on function public.kwiko_digits(text) is
  'Last 10 digits of a phone number — the only form this database compares. '
  'Handles +91, 91, spaces, dashes and bare 10-digit numbers identically.';

-- The signed-in person's phone, from the JWT rather than from a table read.
-- The claim is put there by Supabase Auth itself at verification time, so it
-- cannot be spoofed by the client and costs nothing to read inside a policy.
create or replace function public.kwiko_phone()
returns text
language sql
stable
as $$
  select public.kwiko_digits(
    coalesce(
      auth.jwt() ->> 'phone',
      auth.jwt() -> 'user_metadata' ->> 'phone'
    )
  )
$$;


-- ---------------------------------------------------------------------------
-- 2. Identity columns — the link from a verified login to the app's own rows
--
-- Each of the three roles already had a table with a phone number in it. What
-- none of them had was a link to a *verified* one. These columns are that
-- link, and section 4's trigger fills them in the moment somebody logs in.
--
-- All three are nullable on purpose. A shop can be created by you in the
-- table editor days before its owner first opens the app; a customer row may
-- pre-date this migration entirely. Null means "this row exists but nobody
-- has proved they own it yet", which is a real state, not a broken one.
-- ---------------------------------------------------------------------------

alter table customers add column if not exists auth_user_id uuid;
alter table shops     add column if not exists owner_user_id uuid;

-- riders pre-dates the app (see schema.sql) but may never have been created
-- if you only ever ran the numbered migrations. Either way, after this it
-- exists and has every column the delivery app needs.
create table if not exists riders (
  id uuid primary key default gen_random_uuid(),
  phone text unique not null,
  full_name text not null,
  vehicle_number text,
  driving_license_number text,
  service_area text default 'kovvur',
  is_active boolean default true,
  created_at timestamptz default now()
);

alter table riders add column if not exists auth_user_id uuid;
-- 'bike' | 'cycle' | 'auto' | 'foot'. Free text rather than an enum because
-- the honest answer in a town this size includes "my brother's scooter".
alter table riders add column if not exists vehicle_type text;
-- Approval state. A row existing is NOT permission to deliver — see the note
-- on role resolution below. This is the column you flip to let somebody in.
alter table riders add column if not exists status text not null default 'pending';
alter table riders add column if not exists approved_at timestamptz;
-- Their own switch, not yours: a partner going home for the evening turns
-- this off and stops being offered jobs, without losing their approval.
alter table riders add column if not exists is_online boolean not null default false;
alter table riders add column if not exists last_seen_at timestamptz;

alter table riders drop constraint if exists riders_status_check;
alter table riders add constraint riders_status_check
  check (status in ('pending', 'approved', 'suspended'));

-- Foreign keys added separately so this file survives being run against a
-- database where the columns already exist without them.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'customers_auth_user_fk') then
    alter table customers add constraint customers_auth_user_fk
      foreign key (auth_user_id) references auth.users(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shops_owner_user_fk') then
    alter table shops add constraint shops_owner_user_fk
      foreign key (owner_user_id) references auth.users(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'riders_auth_user_fk') then
    alter table riders add constraint riders_auth_user_fk
      foreign key (auth_user_id) references auth.users(id) on delete set null;
  end if;
end $$;

-- One auth user cannot be two customers. Partial, because plenty of rows
-- legitimately have no link yet and null is not a duplicate.
create unique index if not exists idx_customers_auth_user
  on customers (auth_user_id) where auth_user_id is not null;
create unique index if not exists idx_riders_auth_user
  on riders (auth_user_id) where auth_user_id is not null;

-- The lookups every policy in section 7 runs. Without these, each one is a
-- sequential scan on every row the caller touches.
create index if not exists idx_customers_phone_digits on customers (public.kwiko_digits(phone));
create index if not exists idx_shops_owner_phone_digits on shops (public.kwiko_digits(owner_phone));
create index if not exists idx_riders_phone_digits on riders (public.kwiko_digits(phone));
create index if not exists idx_shops_owner_user on shops (owner_user_id) where owner_user_id is not null;
create index if not exists idx_orders_rider on orders (rider_id) where rider_id is not null;


-- ---------------------------------------------------------------------------
-- 3. Role resolution — the heart of the whole thing
--
-- Three functions, each answering "which row in this table is the person
-- making this request?", and returning null when the answer is "none".
--
-- WHY THEY MATCH ON PHONE AS WELL AS ON auth_user_id
--
-- The obvious version of my_shop_id() is `where owner_user_id = auth.uid()`
-- and nothing else. It is also wrong, in a way that only shows up on the day
-- it matters: you add a shop for a merchant who already has a customer
-- account, and nothing links the two, so they keep landing in the customer
-- app and you get a phone call. Matching on the verified phone as well means
-- the link is made the instant you type their number into the shops table,
-- with no second step for you to forget.
--
-- This is safe precisely BECAUSE the phone comes from the JWT. Supabase put
-- it there after an OTP it generated was typed back correctly. The client
-- never supplies it and cannot alter it without breaking the signature.
--
-- SECURITY DEFINER, and why that is not a loophole here:
-- these functions are called from inside policies on the very tables they
-- read. Without DEFINER, resolving "which shop do I own" would itself be
-- filtered by the shops policy, which calls this function, which... — the
-- policy would recurse. DEFINER breaks the loop. Each function returns a
-- single id belonging to the caller and nothing else, so it leaks nothing
-- even though it reads with the owner's rights.
-- ---------------------------------------------------------------------------

create or replace function public.my_customer_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select c.id
    from customers c
   where auth.uid() is not null
     and (
       c.auth_user_id = auth.uid()
       or (public.kwiko_phone() <> '' and public.kwiko_digits(c.phone) = public.kwiko_phone())
     )
   order by (c.auth_user_id = auth.uid()) desc nulls last
   limit 1
$$;

create or replace function public.my_shop_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.id
    from shops s
   where auth.uid() is not null
     and (
       s.owner_user_id = auth.uid()
       or (public.kwiko_phone() <> '' and public.kwiko_digits(s.owner_phone) = public.kwiko_phone())
     )
   order by (s.owner_user_id = auth.uid()) desc nulls last
   limit 1
$$;

-- Note the status filter. A riders row is a record that somebody applied;
-- it is NOT permission to carry somebody's groceries. Only 'approved' comes
-- back from here, which means a pending or suspended partner falls through
-- every delivery policy below and is treated as an ordinary customer — which
-- is exactly what they are until you say otherwise.
create or replace function public.my_rider_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select r.id
    from riders r
   where auth.uid() is not null
     and r.status = 'approved'
     and coalesce(r.is_active, true)
     and (
       r.auth_user_id = auth.uid()
       or (public.kwiko_phone() <> '' and public.kwiko_digits(r.phone) = public.kwiko_phone())
     )
   order by (r.auth_user_id = auth.uid()) desc nulls last
   limit 1
$$;

-- What the app asks once, right after login, to decide which half of itself
-- to show. The order matters: a person who is both a shop owner and a
-- customer is shown the shop, because that is the account they are working
-- from. Everybody who OTP-verified is at minimum a customer.
create or replace function public.my_role()
returns text
language sql
stable
as $$
  select case
    when auth.uid() is null then 'none'
    when public.my_shop_id() is not null then 'merchant'
    when public.my_rider_id() is not null then 'delivery'
    when public.my_customer_id() is not null then 'customer'
    else 'customer'
  end
$$;

comment on function public.my_role() is
  'The signed-in person''s role, derived server-side from their verified '
  'phone. The client never sends this — it asks for it.';

grant execute on function public.kwiko_digits(text) to anon, authenticated;
grant execute on function public.kwiko_phone()      to anon, authenticated;
grant execute on function public.my_customer_id()   to anon, authenticated;
grant execute on function public.my_shop_id()       to anon, authenticated;
grant execute on function public.my_rider_id()      to anon, authenticated;
grant execute on function public.my_role()          to anon, authenticated;


-- ---------------------------------------------------------------------------
-- 4. First login — provisioning, and claiming what is already yours
--
-- Fires once, when Supabase Auth creates a user after a successful OTP. It
-- does two things, and the second is the interesting one:
--
--   * Finds or creates the customers row for that phone. Every verified
--     person is a customer, including merchants and delivery partners —
--     the shop owner still buys his own vegetables.
--
--   * Claims any shops or riders row already carrying that phone number.
--     This is the whole merchant/partner onboarding story: you type their
--     number into the shops table, they log in, and they are a merchant.
--     No application, no approval screen, no second system.
--
-- Deliberately never DELETES or overwrites a link that already exists, so
-- re-running it or a user re-registering cannot detach a shop from its owner.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  digits text := public.kwiko_digits(new.phone);
  existing_id uuid;
begin
  if digits = '' then
    return new;
  end if;

  select id into existing_id
    from customers
   where public.kwiko_digits(phone) = digits
   order by (auth_user_id is null) asc
   limit 1;

  if existing_id is null then
    insert into customers (phone, auth_user_id)
    values ('+91' || digits, new.id)
    on conflict (phone) do update set auth_user_id = coalesce(customers.auth_user_id, excluded.auth_user_id);
  else
    update customers set auth_user_id = new.id
     where id = existing_id and auth_user_id is null;
  end if;

  -- Claim a shop that was waiting for this number.
  update shops set owner_user_id = new.id
   where owner_user_id is null
     and public.kwiko_digits(owner_phone) = digits;

  -- Same for a delivery partner you added ahead of time.
  update riders set auth_user_id = new.id
   where auth_user_id is null
     and public.kwiko_digits(phone) = digits;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Backfill for everybody who already exists. Safe to re-run; only ever fills
-- a null.
do $$
begin
  update customers c set auth_user_id = u.id
    from auth.users u
   where c.auth_user_id is null
     and public.kwiko_digits(u.phone) <> ''
     and public.kwiko_digits(u.phone) = public.kwiko_digits(c.phone);

  update shops s set owner_user_id = u.id
    from auth.users u
   where s.owner_user_id is null
     and public.kwiko_digits(u.phone) <> ''
     and public.kwiko_digits(u.phone) = public.kwiko_digits(s.owner_phone);

  update riders r set auth_user_id = u.id
    from auth.users u
   where r.auth_user_id is null
     and public.kwiko_digits(u.phone) <> ''
     and public.kwiko_digits(u.phone) = public.kwiko_digits(r.phone);
end $$;


-- ---------------------------------------------------------------------------
-- 5. New tables — applications, terms, and where the rider is right now
-- ---------------------------------------------------------------------------

-- Somebody asking to become a merchant or a delivery partner. Note what this
-- table does NOT do: approving a row here grants nothing by itself. Approval
-- means YOU create the shops or riders row (or flip riders.status to
-- 'approved'), and the role functions in section 3 start returning it. Two
-- steps rather than one, on purpose — a table a user can insert into should
-- never be the same table that decides what they are allowed to do.
create table if not exists role_applications (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references customers(id) on delete set null,
  kind text not null check (kind in ('merchant', 'delivery')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  full_name text not null,
  phone text not null,
  -- Merchant: shop name, what they sell, where it is.
  shop_name text,
  shop_category text,
  shop_address text,
  -- Delivery: what they ride and its number plate.
  vehicle_type text,
  vehicle_number text,
  -- Yours, not theirs. The applicant can read it (so the app can say WHY),
  -- but only the service role can write it.
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- One live application per person per kind. Re-applying after a rejection is
-- allowed; queue-jumping by submitting six copies is not.
create unique index if not exists idx_role_app_live
  on role_applications (auth_user_id, kind) where status = 'pending';
create index if not exists idx_role_app_user on role_applications (auth_user_id, created_at desc);
create index if not exists idx_role_app_queue on role_applications (status, created_at) where status = 'pending';

-- Who agreed to what, and when. This is a legal record, which is why it is a
-- table and not a boolean on the customer row: consent is an event with a
-- date and a document version attached, and "true" cannot tell you which
-- version of the terms somebody actually saw.
create table if not exists terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('customer', 'merchant', 'delivery')),
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  -- Which language the person actually read them in. If a dispute ever turns
  -- on what somebody agreed to, the answer is "the Telugu text of v1", not
  -- "the terms".
  language text
);
create index if not exists idx_terms_user on terms_acceptances (auth_user_id, role, accepted_at desc);
-- Accepting the same version twice is a no-op rather than a second row.
create unique index if not exists idx_terms_once
  on terms_acceptances (auth_user_id, role, terms_version);

-- Where a delivery partner is, now. One row per partner, overwritten rather
-- than appended: the customer's question is "where is my food", not "trace
-- the route it took", and a breadcrumb table for every order in a town this
-- size is a lot of writes to answer a question nobody asked.
create table if not exists rider_locations (
  rider_id uuid primary key references riders(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy_m double precision,
  -- Degrees clockwise from north, when the handset knows. Lets the customer's
  -- map point the marker the way the partner is actually travelling.
  heading double precision,
  speed_mps double precision,
  updated_at timestamptz not null default now()
);

-- Same sanity range as every other coordinate pair in this schema (004).
alter table rider_locations drop constraint if exists rider_locations_range_chk;
alter table rider_locations add constraint rider_locations_range_chk
  check (lat between -90 and 90 and lng between -180 and 180);

-- Everything the app asks about itself, in one round trip.
--
-- It lives HERE rather than up with the other role functions, and that is not
-- tidiness — it reads role_applications and terms_acceptances, and Postgres
-- validates a SQL function's body when the function is created. Defined
-- thirty lines earlier, this file fails on a fresh database with "relation
-- role_applications does not exist", which is a confusing way to be told
-- about a declaration order problem.
-- Everything the app needs to know about who it is talking to, in one round
-- trip. The alternative — four RPCs on every cold start and every return to
-- the foreground — is four times the latency on the slowest moment in the
-- app, for an answer that is always internally consistent anyway because all
-- four derive from the same auth.uid().
--
-- `pending_kind` and `rider_status` are here because "you are a customer" is
-- not the whole truth for somebody who applied last Tuesday and is waiting.
-- The app says so rather than silently showing them the customer home as if
-- nothing had happened.
create or replace function public.my_identity()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'role',         public.my_role(),
    'customer_id',  public.my_customer_id(),
    'shop_id',      public.my_shop_id(),
    'rider_id',     public.my_rider_id(),
    -- Returned in the same '+91XXXXXXXXXX' shape the app has always
    -- displayed, so the profile and account screens need no change.
    'phone',        nullif('+91' || public.kwiko_phone(), '+91'),
    'full_name',    (select full_name from customers where id = public.my_customer_id()),
    'pending_kind', (
      select kind from role_applications
       where auth_user_id = auth.uid() and status = 'pending'
       order by created_at desc limit 1
    ),
    'rider_status', (
      select status from riders
       where auth_user_id = auth.uid()
          or (public.kwiko_phone() <> '' and public.kwiko_digits(phone) = public.kwiko_phone())
       order by (auth_user_id = auth.uid()) desc nulls last
       limit 1
    ),
    'terms_version', (
      select terms_version from terms_acceptances
       where auth_user_id = auth.uid() and role = public.my_role()
       order by accepted_at desc limit 1
    )
  )
$$;

grant execute on function public.my_identity() to anon, authenticated;

-- Orders needed somewhere to record the two moments a delivery actually has,
-- so the customer's ETA has something real to count from and the partner's
-- pay has something real to be calculated from.
alter table orders add column if not exists picked_up_at timestamptz;
alter table orders add column if not exists delivered_at timestamptz;
alter table orders add column if not exists assigned_at timestamptz;
-- What the partner earns for this run. Set when the job is taken, so a later
-- change to the fee schedule never silently rewrites what somebody already
-- earned.
alter table orders add column if not exists delivery_payout numeric(10,2) not null default 0;
-- Why a cancelled order was cancelled, and by whom. Launch-blocking on its
-- own, and free to add while we are here.
alter table orders add column if not exists cancelled_at timestamptz;
alter table orders add column if not exists cancelled_by text;
alter table orders add column if not exists cancel_reason text;

alter table orders drop constraint if exists orders_cancelled_by_check;
alter table orders add constraint orders_cancelled_by_check
  check (cancelled_by is null or cancelled_by in ('customer', 'shop', 'rider', 'system'));


-- ---------------------------------------------------------------------------
-- 6. Server-side guards — the part a modified app cannot argue with
--
-- RLS answers "may you touch this row". It does not answer "may you change
-- THAT column to THAT value", and for money the second question is the one
-- that matters. A policy that lets a customer update their own order (to add
-- a tip, or to cancel) also lets a rebuilt client set total_amount to 1.
--
-- So: a trigger that recomputes the numbers nobody outside this database is
-- allowed to choose, and rejects status moves that make no sense.
-- ---------------------------------------------------------------------------

create or replace function public.guard_order_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  shop_rate numeric(5,2);
  caller_shop uuid := public.my_shop_id();
  caller_rider uuid := public.my_rider_id();
  caller_customer uuid := public.my_customer_id();
begin
  -- The service role is you, in the dashboard or a trusted function. It is
  -- not a client and is not second-guessed.
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select commission_rate into shop_rate from shops where id = new.shop_id;
    -- The commission the shop actually agreed to, not the one the request
    -- asked for. Both the rate and the money are recomputed here, so a
    -- client that posts a 0% rate gets billed the real one anyway.
    new.commission_rate_snapshot := coalesce(shop_rate, 8.00);
    new.commission_amount := round(coalesce(new.goods_total, 0) * new.commission_rate_snapshot / 100.0, 2);
    -- An order always starts at the beginning, belongs to the person placing
    -- it, and starts with no rider and no gratuity.
    new.status := 'placed';
    new.customer_id := coalesce(caller_customer, new.customer_id);
    new.rider_id := null;
    new.tip_amount := 0;
    new.delivery_payout := 0;
    new.picked_up_at := null;
    new.delivered_at := null;
    new.assigned_at := null;
    return new;
  end if;

  -- From here down: UPDATE. Start by pinning everything nobody may ever
  -- change after the fact, then allow specific moves back, per role.
  new.id := old.id;
  new.customer_id := old.customer_id;
  new.shop_id := old.shop_id;
  new.address_id := old.address_id;
  new.goods_total := old.goods_total;
  new.delivery_fee := old.delivery_fee;
  new.commission_rate_snapshot := old.commission_rate_snapshot;
  new.commission_amount := old.commission_amount;
  new.discount_amount := old.discount_amount;
  new.total_amount := old.total_amount;
  new.created_at := old.created_at;

  if caller_customer is not null and old.customer_id = caller_customer then
    -- A customer may tip, and may cancel while the shop has not started. The
    -- tip is bounded: a mis-typed field should not be able to charge someone
    -- ten thousand rupees at their own door.
    if new.tip_amount is distinct from old.tip_amount then
      if new.tip_amount < 0 or new.tip_amount > 500 then
        raise exception 'Tip must be between 0 and 500';
      end if;
      if old.status in ('delivered', 'cancelled') then
        raise exception 'Order is closed';
      end if;
    end if;

    if new.status is distinct from old.status then
      if new.status <> 'cancelled' then
        raise exception 'A customer may only cancel';
      end if;
      if old.status not in ('placed', 'confirmed') then
        raise exception 'Too late to cancel — the shop has started this order';
      end if;
      new.cancelled_by := 'customer';
      new.cancelled_at := now();
    end if;

  elsif caller_shop is not null and old.shop_id = caller_shop then
    -- The shop owns the middle of the order's life, and may hand it to a
    -- rider by leaving it in ready_for_pickup.
    new.tip_amount := old.tip_amount;
    if new.status is distinct from old.status then
      if old.status in ('delivered', 'cancelled') then
        raise exception 'Order is closed';
      end if;
      if new.status = 'cancelled' then
        new.cancelled_by := 'shop';
        new.cancelled_at := now();
      end if;
    end if;

  elsif caller_rider is not null then
    -- A partner may take an unassigned job that is ready, and may move only
    -- their own job, only forwards.
    new.tip_amount := old.tip_amount;
    if old.rider_id is null and new.rider_id = caller_rider then
      if old.status <> 'ready_for_pickup' then
        raise exception 'That job is not ready for pickup yet';
      end if;
      new.assigned_at := now();
      -- Priced at the moment of acceptance: the delivery fee the customer
      -- paid is what the partner earns, and a later change to the fee never
      -- reaches back into a job already taken.
      new.delivery_payout := old.delivery_fee;
    elsif old.rider_id is distinct from caller_rider then
      raise exception 'Not your delivery';
    else
      new.rider_id := old.rider_id;
      new.assigned_at := old.assigned_at;
      new.delivery_payout := old.delivery_payout;
    end if;

    if new.status is distinct from old.status then
      if not (
        (old.status = 'ready_for_pickup' and new.status = 'picked_up')
        or (old.status = 'picked_up' and new.status = 'delivered')
      ) then
        raise exception 'A delivery partner cannot move an order from % to %', old.status, new.status;
      end if;
    end if;
  else
    raise exception 'Not your order';
  end if;

  -- Timestamps are recorded by the database, from the database's clock. A
  -- handset with the wrong date should not be able to claim a delivery
  -- happened yesterday.
  if new.status = 'picked_up' and old.status <> 'picked_up' then
    new.picked_up_at := now();
  end if;
  if new.status = 'delivered' and old.status <> 'delivered' then
    new.delivered_at := now();
  end if;

  return new;
end $$;

drop trigger if exists guard_order_write_trg on orders;
create trigger guard_order_write_trg
  before insert or update on orders
  for each row execute function public.guard_order_write();

-- Order lines are a snapshot of a purchase. Once written they are evidence,
-- not a working document — the shop's payout and the customer's receipt are
-- both computed from them.
create or replace function public.guard_order_item_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    raise exception 'Order lines cannot be edited';
  end if;

  select price, name into p from products where id = new.product_id;
  if p is null then
    -- A line with no product behind it (a deleted product, or an id that was
    -- never real) keeps whatever the client sent, but is still bounded below.
    if new.quantity < 1 then raise exception 'Quantity must be at least 1'; end if;
    new.line_total := round(coalesce(new.unit_price, 0) * new.quantity, 2);
    return new;
  end if;

  if new.quantity < 1 or new.quantity > 99 then
    raise exception 'Quantity must be between 1 and 99';
  end if;
  -- The shop's price, not the submitted one.
  new.unit_price := p.price;
  new.product_name_snapshot := coalesce(new.product_name_snapshot, p.name);
  new.line_total := round(p.price * new.quantity, 2);
  return new;
end $$;

drop trigger if exists guard_order_item_write_trg on order_items;
create trigger guard_order_item_write_trg
  before insert or update on order_items
  for each row execute function public.guard_order_item_write();

-- A partner may only ever write their own position, and only while approved.
create or replace function public.guard_rider_location()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.rider_id is distinct from public.my_rider_id() then
    raise exception 'Not your location to set';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists guard_rider_location_trg on rider_locations;
create trigger guard_rider_location_trg
  before insert or update on rider_locations
  for each row execute function public.guard_rider_location();

-- A partner cannot approve themselves. status and approved_at are yours.
create or replace function public.guard_rider_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  new.status := old.status;
  new.approved_at := old.approved_at;
  new.phone := old.phone;
  new.auth_user_id := old.auth_user_id;
  new.is_active := old.is_active;
  return new;
end $$;

drop trigger if exists guard_rider_write_trg on riders;
create trigger guard_rider_write_trg
  before update on riders
  for each row execute function public.guard_rider_write();

-- Likewise a merchant cannot approve their own shop or cut their own
-- commission rate.
create or replace function public.guard_shop_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  new.commission_rate := old.commission_rate;
  new.is_approved := old.is_approved;
  new.owner_phone := old.owner_phone;
  new.owner_user_id := old.owner_user_id;
  return new;
end $$;

drop trigger if exists guard_shop_write_trg on shops;
create trigger guard_shop_write_trg
  before update on shops
  for each row execute function public.guard_shop_write();

-- An application's verdict is not the applicant's to write.
create or replace function public.guard_role_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.auth_user_id := auth.uid();
    new.customer_id := public.my_customer_id();
    new.status := 'pending';
    new.review_note := null;
    new.reviewed_at := null;
    return new;
  end if;
  raise exception 'An application cannot be edited once submitted';
end $$;

drop trigger if exists guard_role_application_trg on role_applications;
create trigger guard_role_application_trg
  before insert or update on role_applications
  for each row execute function public.guard_role_application();


-- ---------------------------------------------------------------------------
-- 7. The policies
--
-- Everything above exists so that these can be written honestly. Read them as
-- sentences: each one is a claim about who a row belongs to.
--
-- Two tables stay world-readable and that is deliberate: `shops` and
-- `products` are a shop window. Nothing in them is private — it is the same
-- information painted on a board outside the shop — and the app needs them
-- before anyone has logged in.
-- ---------------------------------------------------------------------------

alter table riders            enable row level security;
alter table rider_locations   enable row level security;
alter table role_applications enable row level security;
alter table terms_acceptances enable row level security;

-- Clear out every policy from 002/006/008 so there is no `using (true)` left
-- behind on any table. Anything not re-created below is, from here, denied.
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename in (
         'customers', 'addresses', 'shops', 'products', 'categories',
         'orders', 'order_items', 'order_status_history', 'reviews',
         'push_tokens', 'notification_preferences', 'notification_log',
         'stock_watchers', 'cart_snapshots', 'promotions',
         'riders', 'rider_locations', 'role_applications', 'terms_acceptances',
         'payments', 'refunds', 'complaints'
       )
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- --- The shop window: readable by anyone, writable by its owner -----------

create policy "shops public read" on shops
  for select using (true);
create policy "shops owner update" on shops
  for update using (id = public.my_shop_id()) with check (id = public.my_shop_id());

create policy "products public read" on products
  for select using (true);
create policy "products owner write" on products
  for insert with check (shop_id = public.my_shop_id());
create policy "products owner update" on products
  for update using (shop_id = public.my_shop_id()) with check (shop_id = public.my_shop_id());
create policy "products owner delete" on products
  for delete using (shop_id = public.my_shop_id());

create policy "categories public read" on categories
  for select using (true);
create policy "categories owner write" on categories
  for insert with check (shop_id = public.my_shop_id());
create policy "categories owner update" on categories
  for update using (shop_id = public.my_shop_id()) with check (shop_id = public.my_shop_id());
create policy "categories owner delete" on categories
  for delete using (shop_id = public.my_shop_id());

create policy "promotions public read" on promotions
  for select using (true);

-- --- People ---------------------------------------------------------------
--
-- A customer row is a name and a phone number. It is readable by its owner,
-- and by whoever is currently serving them: the shop with their live order,
-- and the partner carrying it. Nobody else, ever — this is the single policy
-- that was most badly broken before.

create policy "customers read own" on customers
  for select using (
    id = public.my_customer_id()
    -- The shop keeps access to the customers who have ordered from it,
    -- including past orders: a merchant fielding "my order last Tuesday was
    -- short" needs to know who is calling, and their own order history is
    -- the one place that answer lives. What they may DO with it is bounded
    -- by the merchant terms, not by this policy.
    or exists (
      select 1 from orders o
       where o.customer_id = customers.id
         and public.my_shop_id() is not null
         and o.shop_id = public.my_shop_id()
    )
    -- A delivery partner does NOT. Their access is the length of one
    -- delivery and not a minute longer, which is exactly what the partner
    -- terms promise them and what the customer terms promise the customer:
    -- "the delivery partner sees them while the order is with them, and
    -- loses access once it is delivered". The status filter is what makes
    -- that sentence true rather than aspirational — without it, one delivery
    -- would hand somebody a customer's name and number permanently.
    or exists (
      select 1 from orders o
       where o.customer_id = customers.id
         and public.my_rider_id() is not null
         and o.rider_id = public.my_rider_id()
         and o.status not in ('delivered', 'cancelled')
    )
  );
create policy "customers update own" on customers
  for update using (id = public.my_customer_id()) with check (id = public.my_customer_id());
-- Inserting is the trigger's job in section 4, not the app's.
create policy "customers self insert" on customers
  for insert with check (
    auth.uid() is not null
    and public.kwiko_digits(phone) = public.kwiko_phone()
  );

create policy "addresses own" on addresses
  for all
  using (customer_id = public.my_customer_id())
  with check (customer_id = public.my_customer_id());

-- The delivery address of a live order, visible to the two people who need to
-- find the door and to nobody else. Separate from the policy above because it
-- is read-only and time-bounded: once the order is delivered or cancelled,
-- the address stops being visible again.
create policy "addresses visible while delivering" on addresses
  for select using (
    exists (
      select 1 from orders o
       where o.address_id = addresses.id
         and o.status not in ('delivered', 'cancelled')
         and (
           (public.my_shop_id() is not null and o.shop_id = public.my_shop_id())
           or (public.my_rider_id() is not null and o.rider_id = public.my_rider_id())
         )
    )
  );

-- --- Orders ---------------------------------------------------------------

create policy "orders read" on orders
  for select using (
    customer_id = public.my_customer_id()
    or shop_id = public.my_shop_id()
    or rider_id = public.my_rider_id()
    -- The open job queue: a partner may see work that is ready and unclaimed.
    -- Deliberately narrow — ready_for_pickup only, unassigned only — so the
    -- queue is a list of jobs rather than a window onto the whole town.
    or (
      public.my_rider_id() is not null
      and rider_id is null
      and status = 'ready_for_pickup'
    )
  );

create policy "orders customer insert" on orders
  for insert with check (customer_id = public.my_customer_id());

create policy "orders update by participants" on orders
  for update using (
    customer_id = public.my_customer_id()
    or shop_id = public.my_shop_id()
    or rider_id = public.my_rider_id()
    or (
      public.my_rider_id() is not null
      and rider_id is null
      and status = 'ready_for_pickup'
    )
  )
  with check (
    customer_id = public.my_customer_id()
    or shop_id = public.my_shop_id()
    or rider_id = public.my_rider_id()
  );

create policy "order_items read" on order_items
  for select using (
    exists (
      select 1 from orders o
       where o.id = order_items.order_id
         and (
           o.customer_id = public.my_customer_id()
           or o.shop_id = public.my_shop_id()
           or o.rider_id = public.my_rider_id()
           or (public.my_rider_id() is not null and o.rider_id is null and o.status = 'ready_for_pickup')
         )
    )
  );
create policy "order_items customer insert" on order_items
  for insert with check (
    exists (
      select 1 from orders o
       where o.id = order_items.order_id
         and o.customer_id = public.my_customer_id()
    )
  );

create policy "order_status_history read" on order_status_history
  for select using (
    exists (
      select 1 from orders o
       where o.id = order_status_history.order_id
         and (
           o.customer_id = public.my_customer_id()
           or o.shop_id = public.my_shop_id()
           or o.rider_id = public.my_rider_id()
         )
    )
  );
create policy "order_status_history insert by participants" on order_status_history
  for insert with check (
    exists (
      select 1 from orders o
       where o.id = order_status_history.order_id
         and (
           o.customer_id = public.my_customer_id()
           or o.shop_id = public.my_shop_id()
           or o.rider_id = public.my_rider_id()
         )
    )
  );

-- --- Reviews --------------------------------------------------------------
-- Public to read, because a rating nobody can see is not a rating. Writable
-- only by the person who actually bought the thing.

create policy "reviews public read" on reviews
  for select using (true);
create policy "reviews customer insert" on reviews
  for insert with check (
    customer_id = public.my_customer_id()
    and exists (
      select 1 from orders o
       where o.id = reviews.order_id
         and o.customer_id = public.my_customer_id()
         and o.status = 'delivered'
    )
  );

-- --- Delivery partners ----------------------------------------------------

create policy "riders read self and assigned" on riders
  for select using (
    id = public.my_rider_id()
    or auth_user_id = auth.uid()
    or exists (
      select 1 from orders o
       where o.rider_id = riders.id
         and o.status not in ('delivered', 'cancelled')
         and (o.customer_id = public.my_customer_id() or o.shop_id = public.my_shop_id())
    )
  );
create policy "riders update self" on riders
  for update using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

-- The customer's live map. Readable exactly while somebody is on their way,
-- by the customer waiting and the shop that handed the bag over.
create policy "rider_locations read while delivering" on rider_locations
  for select using (
    rider_id = public.my_rider_id()
    or exists (
      select 1 from orders o
       where o.rider_id = rider_locations.rider_id
         and o.status in ('ready_for_pickup', 'picked_up')
         and (o.customer_id = public.my_customer_id() or o.shop_id = public.my_shop_id())
    )
  );
create policy "rider_locations write own" on rider_locations
  for insert with check (rider_id = public.my_rider_id());
create policy "rider_locations update own" on rider_locations
  for update using (rider_id = public.my_rider_id()) with check (rider_id = public.my_rider_id());

-- --- Applications and consent --------------------------------------------

create policy "role_applications own" on role_applications
  for select using (auth_user_id = auth.uid());
create policy "role_applications insert own" on role_applications
  for insert with check (auth_user_id = auth.uid());

create policy "terms own read" on terms_acceptances
  for select using (auth_user_id = auth.uid());
create policy "terms own insert" on terms_acceptances
  for insert with check (auth_user_id = auth.uid());

-- --- Notifications --------------------------------------------------------
-- These key on (owner_type, owner_id) where owner_id is a customer id, a SHOP
-- id, or a rider id depending on the type. One expression covers all three.

do $$
declare
  tbl text;
  owns text := $q$(
       (owner_type = 'customer' and owner_id = public.my_customer_id())
    or (owner_type = 'merchant' and owner_id = public.my_shop_id())
    or (owner_type = 'delivery' and owner_id = public.my_rider_id())
  )$q$;
begin
  foreach tbl in array array['push_tokens', 'notification_preferences', 'notification_log']
  loop
    execute format('create policy "notif read own" on %I for select using %s', tbl, owns);
    execute format('create policy "notif insert own" on %I for insert with check %s', tbl, owns);
    execute format('create policy "notif update own" on %I for update using %s with check %s', tbl, owns, owns);
  end loop;
end $$;

-- The two notification tables carry a role in a text column, and 'delivery'
-- was not one of the allowed values before the delivery app existed.
do $$
begin
  alter table push_tokens drop constraint if exists push_tokens_owner_type_check;
  alter table push_tokens add constraint push_tokens_owner_type_check
    check (owner_type in ('customer', 'merchant', 'delivery'));
  alter table notification_preferences drop constraint if exists notification_preferences_owner_type_check;
  alter table notification_preferences add constraint notification_preferences_owner_type_check
    check (owner_type in ('customer', 'merchant', 'delivery'));
exception when undefined_table then
  null;
end $$;

create policy "stock_watchers own" on stock_watchers
  for all using (customer_id = public.my_customer_id())
  with check (customer_id = public.my_customer_id());

create policy "cart_snapshots own" on cart_snapshots
  for all using (customer_id = public.my_customer_id())
  with check (customer_id = public.my_customer_id());

-- --- Tables the app never touches from the client -------------------------
-- payments, refunds and complaints exist in schema.sql and have no screens.
-- RLS on with no policy means the client cannot reach them at all, which is
-- the correct posture for a table holding money movements.

do $$
declare
  tbl text;
begin
  foreach tbl in array array['payments', 'refunds', 'complaints']
  loop
    if to_regclass('public.' || tbl) is not null then
      execute format('alter table %I enable row level security', tbl);
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------------
-- 8. Column-level protection
--
-- RLS decides rows. A customer watching their delivery can legitimately read
-- the riders row of the person bringing it — they need the name to greet them
-- and the number to call. They have no business reading a driving licence
-- number, and no policy can express that, because policies do not see
-- columns. Grants do.
-- ---------------------------------------------------------------------------

-- The trap here, and it is a quiet one: a column-level REVOKE does nothing
-- while a table-level SELECT grant is in place, and Supabase grants exactly
-- that to anon and authenticated by default. `revoke select (col) on riders`
-- runs without error, reports success, and changes nothing at all.
--
-- The only way to restrict a column is to take the table-level grant away and
-- hand back the columns individually. Everything the app actually reads is
-- listed below; the licence number is simply not among them, so a client
-- asking for it is refused by the engine rather than by our good intentions.
--
-- This is also why nothing in the app may `select *` from riders — it would
-- now fail. It does not: LivePartnerCard asks for three columns by name and
-- DeliveryContext asks for one.
do $$
declare
  readable text := 'id, phone, full_name, vehicle_number, vehicle_type, service_area, '
                   'is_active, status, approved_at, is_online, last_seen_at, '
                   'auth_user_id, created_at';
begin
  execute 'revoke select on riders from anon, authenticated';
  execute format('grant select (%s) on riders to anon, authenticated', readable);
exception when undefined_column then
  -- An older riders table missing one of these columns: fall back to the
  -- table grant rather than locking the delivery app out of its own data.
  execute 'grant select on riders to anon, authenticated';
end $$;


-- ---------------------------------------------------------------------------
-- 9. Realtime
--
-- The customer's tracking screen and the partner's job queue both want to
-- hear about changes rather than poll. Adding a table to this publication is
-- safe: Realtime respects the policies above, so a subscriber is only ever
-- sent rows they could have read anyway.
-- ---------------------------------------------------------------------------

do $$
declare
  tbl text;
begin
  foreach tbl in array array['orders', 'rider_locations', 'order_status_history']
  loop
    begin
      execute format('alter publication supabase_realtime add table %I', tbl);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;


-- ---------------------------------------------------------------------------
-- 10. Check your own work
--
-- Run these after the migration. They are the difference between "the file
-- ran" and "the thing the file was for is true".
--
-- (a) Nothing should still be wide open. This must return ZERO rows:
--
--       select tablename, policyname, cmd, qual
--         from pg_policies
--        where schemaname = 'public'
--          and qual = 'true'
--          and tablename not in ('shops', 'products', 'categories', 'promotions', 'reviews')
--        order by tablename;
--
-- (b) Every table should have RLS on. Also zero rows:
--
--       select relname from pg_class
--        where relnamespace = 'public'::regnamespace
--          and relkind = 'r' and not relrowsecurity;
--
-- (c) Who is linked to what. After your first real login, the row for that
--     phone number should have an auth_user_id:
--
--       select phone, auth_user_id is not null as linked from customers order by created_at desc limit 5;
--
-- (d) Make somebody a delivery partner. Two statements, and the second is
--     the one that actually grants it:
--
--       insert into riders (phone, full_name, vehicle_type, status)
--       values ('+919876543210', 'Name Here', 'bike', 'approved')
--       on conflict (phone) do update set status = 'approved', approved_at = now();
--
--       update riders set approved_at = now() where status = 'approved' and approved_at is null;
--
-- (e) Make somebody a merchant — set the owner_phone on their shop, and the
--     next time they log in they are a merchant:
--
--       update shops set owner_phone = '+919876543210' where name = 'Their Shop';
--
-- (f) The application queue you review:
--
--       select created_at, kind, full_name, phone, shop_name, vehicle_type
--         from role_applications where status = 'pending' order by created_at;
-- ---------------------------------------------------------------------------
