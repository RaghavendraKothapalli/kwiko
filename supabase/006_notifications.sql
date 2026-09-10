-- ============================================================================
-- Kwiko 006 — notifications
--
-- Real push notifications: order status (packed/preparing/on the way/
-- delivered), a feedback-rating nudge after delivery, back-in-stock alerts,
-- abandoned-cart reminders, "order stuck" alerts, and offer/re-engagement
-- pings — plus the tables an in-app notification history reads from.
--
-- Run this whole file once in the Supabase SQL editor (Database → SQL editor
-- → New query → paste → Run). It is additive and guarded throughout, so it is
-- safe to run again.
--
-- THIS FILE ALONE DOES NOT SEND ANYTHING. Two more one-time steps, both in
-- KWIKO-008-NOTES.md, finish the wiring:
--   1. Deploy the two Edge Functions in supabase/functions/.
--   2. Run the app_config INSERT near the bottom of this file with YOUR
--      project URL and a secret you choose.
-- Skip either step and the app still works — every notification call is
-- guarded to silently no-op rather than break an order.
--
-- WHY A `private` SCHEMA
-- -----------------------
-- PostgREST (what the app's Supabase client talks to) only ever exposes the
-- `public` schema. app_config holds a value that authorizes calls into your
-- own Edge Functions — not a secret worth a lot on its own, but it has no
-- business being fetchable with the app's anon key, so it lives somewhere
-- PostgREST cannot reach at all rather than behind a policy that has to be
-- gotten right.
--
-- WHY TRIGGERS FOR SOME THINGS AND A CRON JOB FOR OTHERS
-- --------------------------------------------------------
-- "Your order was packed" is an event — it happens the instant a row changes,
-- so a trigger fires it immediately. "You left items in your cart 2 hours
-- ago" is not an event anything writes — nobody performs the action "become
-- idle" — so something has to periodically ask "who has been idle for 2
-- hours now?". That something is pg_cron, running every 15 minutes.
-- ============================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;
-- If either line above errors with "permission denied" or similar, enable it
-- from the dashboard instead: Database → Extensions → search "pg_net" /
-- "pg_cron" → toggle on → re-run this file.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- 1. Config — filled in by you, near the bottom of this file
-- ---------------------------------------------------------------------------
create table if not exists private.app_config (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Push tokens — one row per device a customer or shop has opened Kwiko on
-- ---------------------------------------------------------------------------
create table if not exists push_tokens (
  id          uuid primary key default gen_random_uuid(),
  -- 'customer' or 'merchant'. A merchant's owner_id is their SHOP id, not a
  -- person id — that is what every other merchant table already keys on.
  owner_type  text not null check (owner_type in ('customer', 'merchant')),
  owner_id    uuid not null,
  token       text not null,
  platform    text,
  device_name text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_type, owner_id, token)
);
create index if not exists idx_push_tokens_owner
  on push_tokens (owner_type, owner_id) where is_active;

-- ---------------------------------------------------------------------------
-- 3. Preferences — missing row means "defaults", not "opted out". Every
--    reader of this table treats a missing row that way; see the two Edge
--    Functions.
-- ---------------------------------------------------------------------------
create table if not exists notification_preferences (
  owner_type        text not null check (owner_type in ('customer', 'merchant')),
  owner_id          uuid not null,
  order_updates     boolean not null default true,
  cart_reminders    boolean not null default true,
  promotions        boolean not null default true,
  restock_alerts    boolean not null default true,
  -- Nothing promotional fires in this window. Order-status pushes ignore it —
  -- "your order is on the way" at 11pm is information the customer is
  -- waiting for, not a marketing ping.
  quiet_hours_start time not null default '22:00',
  quiet_hours_end   time not null default '08:00',
  updated_at        timestamptz not null default now(),
  primary key (owner_type, owner_id)
);

-- ---------------------------------------------------------------------------
-- 4. Log — every push actually sent. Two jobs: it is what the in-app
--    Notifications screen reads (so the history exists even if the OS-level
--    push never arrived), and it is how the cron function knows who it has
--    already nudged, so it never re-asks the same question every 15 minutes.
-- ---------------------------------------------------------------------------
create table if not exists notification_log (
  id           uuid primary key default gen_random_uuid(),
  owner_type   text not null,
  owner_id     uuid not null,
  category     text not null, -- order_status | feedback_request | restock | cart_reminder | order_stuck | engagement
  related_type text,
  related_id   uuid,
  title        text not null,
  body         text not null,
  sent_at      timestamptz not null default now(),
  status       text not null default 'sent',
  -- Set when the in-app Notifications screen has shown this row to its
  -- owner, so the bell badge can count what is actually unseen rather than
  -- everything ever sent.
  read_at      timestamptz
);
create index if not exists idx_notification_log_reader
  on notification_log (owner_type, owner_id, sent_at desc);
create index if not exists idx_notification_log_unread
  on notification_log (owner_type, owner_id) where read_at is null;
create index if not exists idx_notification_log_cap
  on notification_log (owner_type, owner_id, category, sent_at desc);

-- ---------------------------------------------------------------------------
-- 5. Restock watchers — "notify me" tapped on an out-of-stock product
-- ---------------------------------------------------------------------------
create table if not exists stock_watchers (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references customers(id) on delete cascade,
  product_id   uuid not null references products(id) on delete cascade,
  created_at   timestamptz not null default now(),
  -- Set once notified, and the row is left behind rather than deleted, so a
  -- customer who asks again after that gets a fresh row instead of silently
  -- doing nothing.
  notified_at  timestamptz
);
-- A plain UNIQUE(customer_id, product_id) would not actually stop duplicates
-- here — every NULL notified_at counts as distinct in Postgres, so two taps
-- before the restock would insert two live watches. A partial index over
-- only the un-notified rows is what actually enforces "one active watch per
-- product", while still letting a new watch be created after the first one
-- fires.
create unique index if not exists idx_stock_watchers_active
  on stock_watchers (customer_id, product_id) where notified_at is null;

-- ---------------------------------------------------------------------------
-- 6. Cart snapshots — the app has no server-side cart today (CartContext is
--    in-memory only), so there is nothing for "who has an abandoned cart" to
--    query. This table is that: the app writes it every time the cart
--    changes and clears it at checkout. It is a snapshot for the cron job to
--    read, not a second source of truth — the in-app cart still lives in
--    CartContext exactly as before.
-- ---------------------------------------------------------------------------
create table if not exists cart_snapshots (
  customer_id uuid primary key references customers(id) on delete cascade,
  shop_id     uuid references shops(id),
  items       jsonb not null default '[]'::jsonb,
  item_count  int not null default 0,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 7. Promotions — what the "new offers" engagement ping reads. Empty today;
--    insert a row yourself to run a promo (there is no composer screen for
--    this yet — see the notes for why that was left out of this build).
-- ---------------------------------------------------------------------------
create table if not exists promotions (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null,
  is_active  boolean not null default true,
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 8. The HTTP call every trigger below shares. Reads project_url and
--    dispatch_secret from app_config; if either is missing (you have not run
--    the INSERT near the bottom of this file yet) it does nothing at all —
--    an order can always be placed, packed and delivered whether or not
--    notifications are wired up.
-- ---------------------------------------------------------------------------
create or replace function private.dispatch_push(items jsonb)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_url    text;
  v_secret text;
begin
  if items is null or jsonb_array_length(items) = 0 then
    return;
  end if;

  select value into v_url    from private.app_config where key = 'project_url';
  select value into v_secret from private.app_config where key = 'dispatch_secret';
  if v_url is null or v_secret is null then
    return;
  end if;

  perform net.http_post(
    url     := v_url || '/functions/v1/push-send',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-kwiko-secret', v_secret
    ),
    body := jsonb_build_object('items', items)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Order status → push. Fires off order_status_history, not orders itself,
--    because order_status_history is already the single place every status
--    change lands (see src/lib/orderActions.ts) — hanging this off `orders`
--    directly would mean writing the same case-statement logic twice the day
--    a second code path updates order status without going through that
--    history insert.
-- ---------------------------------------------------------------------------
create or replace function private.notify_order_status()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_customer_id uuid;
  v_shop_name   text;
  v_title       text;
  v_body        text;
begin
  select o.customer_id, s.name into v_customer_id, v_shop_name
  from orders o join shops s on s.id = o.shop_id
  where o.id = new.order_id;

  if v_customer_id is null then
    return new;
  end if;

  case new.status
    when 'confirmed' then
      v_title := 'Order confirmed';
      v_body  := coalesce(v_shop_name, 'The shop') || ' has accepted your order.';
    when 'preparing' then
      v_title := 'Being prepared';
      v_body  := coalesce(v_shop_name, 'The shop') || ' is preparing your order now.';
    when 'ready_for_pickup' then
      v_title := 'Packed and ready';
      v_body  := 'Your order is packed and waiting for pickup.';
    when 'picked_up' then
      v_title := 'On the way';
      v_body  := 'Your order has left ' || coalesce(v_shop_name, 'the shop') || '.';
    when 'delivered' then
      v_title := 'Delivered';
      v_body  := 'Enjoy! Tap to rate your order.';
    when 'cancelled' then
      v_title := 'Order cancelled';
      v_body  := 'Your order was cancelled. Tap for details.';
    else
      return new;
  end case;

  -- Order status is not a preference — a customer cannot turn off "did my
  -- order arrive" the way they can turn off promotions — so this does not
  -- consult notification_preferences at all.
  perform private.dispatch_push(jsonb_build_array(jsonb_build_object(
    'owner_type', 'customer',
    'owner_id',   v_customer_id,
    'category',   'order_status',
    'related_type', 'order',
    'related_id', new.order_id,
    'title', v_title,
    'body',  v_body,
    'data',  jsonb_build_object('type', 'order_status', 'order_id', new.order_id, 'status', new.status)
  )));

  return new;
end;
$$;

drop trigger if exists trg_notify_order_status on order_status_history;
create trigger trg_notify_order_status
  after insert on order_status_history
  for each row execute function private.notify_order_status();

-- ---------------------------------------------------------------------------
-- 10. Restock → push, to everyone who tapped "notify me" on this product.
-- ---------------------------------------------------------------------------
create or replace function private.notify_restock()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_items jsonb;
begin
  if not (coalesce(old.is_available, true) = false and new.is_available = true) then
    return new;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'owner_type', 'customer',
    'owner_id',   w.customer_id,
    'category',   'restock',
    'related_type', 'product',
    'related_id', new.id,
    'title', 'Back in stock',
    'body',  new.name || ' is back in stock.',
    'data',  jsonb_build_object('type', 'restock', 'product_id', new.id, 'shop_id', new.shop_id)
  )), '[]'::jsonb)
  into v_items
  from stock_watchers w
  left join notification_preferences np
    on np.owner_type = 'customer' and np.owner_id = w.customer_id
  where w.product_id = new.id
    and w.notified_at is null
    and coalesce(np.restock_alerts, true);

  perform private.dispatch_push(v_items);

  -- Only the rows that were ACTUALLY included above get consumed. Stamping
  -- every un-notified row here — including ones excluded because that
  -- customer has restock_alerts off — would spend their watch silently: no
  -- push was sent, but notified_at is now set, so turning the preference
  -- back on later does nothing (there is no "notify me" button to press
  -- again once the product is back in stock). This mirrors the same
  -- restock_alerts filter the SELECT above uses, so a row is only ever
  -- marked done when a push for it was actually attempted.
  update stock_watchers w set notified_at = now()
  where w.product_id = new.id
    and w.notified_at is null
    and coalesce(
      (select np.restock_alerts from notification_preferences np
       where np.owner_type = 'customer' and np.owner_id = w.customer_id),
      true
    );

  return new;
end;
$$;

drop trigger if exists trg_notify_restock on products;
create trigger trg_notify_restock
  after update of is_available on products
  for each row execute function private.notify_restock();

-- ---------------------------------------------------------------------------
-- 11. The cron job. Every 15 minutes it wakes supabase/functions/
--     notification-cron, which does the actual "who is due for what" work
--     (that logic lives in TypeScript, not SQL — see that file's own
--     comments for why: it needs to check notification_log for caps, which
--     is much more readable as a couple of queries than as one giant SQL
--     statement).
-- ---------------------------------------------------------------------------
select cron.unschedule('kwiko-notification-cron')
where exists (select 1 from cron.job where jobname = 'kwiko-notification-cron');

select cron.schedule(
  'kwiko-notification-cron',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select value from private.app_config where key = 'project_url') || '/functions/v1/notification-cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-kwiko-secret', (select value from private.app_config where key = 'dispatch_secret')
    )
  )
  where exists (select 1 from private.app_config where key = 'project_url')
    and exists (select 1 from private.app_config where key = 'dispatch_secret');
  $$
);

-- ---------------------------------------------------------------------------
-- 12. Row Level Security — matching 002_upgrade.sql's existing policy
--     exactly (same TESTING PHASE reasoning, same "App full access" shape):
--     these six tables would otherwise be the ONLY ones in the whole schema
--     with no RLS at all, which is worse than the rest of the app's
--     already-permissive stance, not equal to it — anyone holding the anon
--     key could read every customer's and shop's raw push token, or a
--     stranger's live cart contents, with no policy standing in the way at
--     all. Enabling RLS with the same permissive policy the rest of the
--     schema uses at least makes this table's exposure match the rest of
--     the app's documented, flagged, TESTING-PHASE posture — not fix it
--     outright, which needs real auth (see 002_upgrade.sql's own note).
-- ---------------------------------------------------------------------------
alter table push_tokens              enable row level security;
alter table notification_preferences enable row level security;
alter table notification_log         enable row level security;
alter table stock_watchers           enable row level security;
alter table cart_snapshots           enable row level security;
alter table promotions               enable row level security;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'push_tokens', 'notification_preferences', 'notification_log',
    'stock_watchers', 'cart_snapshots', 'promotions'
  ]
  loop
    execute format('drop policy if exists "App full access" on %I', tbl);
    execute format(
      'create policy "App full access" on %I for all using (true) with check (true)', tbl
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 13. YOUR TURN — replace both values below with your real ones, then run
--     just this one statement (select it and run, or run the whole file
--     again — it is written to be safe either way).
--
--     project_url:      Settings → Data API → Project URL (Kwiko's Supabase
--                        project, https://something.supabase.co, no
--                        trailing slash).
--     dispatch_secret:   any long random string you make up right now — for
--                        example, mash the keyboard for 30 characters. Write
--                        the SAME string into the Edge Function secret in
--                        step 2 of the notes (they must match exactly).
-- ---------------------------------------------------------------------------
insert into private.app_config (key, value) values
  ('project_url',     'https://YOUR-PROJECT-REF.supabase.co'),
  ('dispatch_secret', 'REPLACE-WITH-YOUR-OWN-LONG-RANDOM-STRING')
on conflict (key) do update set value = excluded.value, updated_at = now();

-- ---------------------------------------------------------------------------
-- Done. Check it landed:
--   select * from private.app_config;
--   select jobname, schedule, active from cron.job where jobname = 'kwiko-notification-cron';
-- ---------------------------------------------------------------------------
