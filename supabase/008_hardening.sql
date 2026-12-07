-- Kwiko — security hardening, pass 1
--
-- Run this whole file once in the Supabase SQL Editor. It is idempotent and
-- changes no data.
--
-- ===========================================================================
-- READ THIS PART. It is the most important thing in the repository.
-- ===========================================================================
--
-- Every table in this project currently carries one policy:
--
--     create policy "App full access" on <table> for all using (true) with check (true)
--
-- That is RLS switched on and then told to allow everything. It was a
-- deliberate testing-phase decision (see the note in 002_upgrade.sql) and it
-- is fine while the only person holding the app is you. It stops being fine
-- the moment a stranger installs it, because:
--
--   * The anon key is PUBLIC BY DESIGN. It ships inside the APK. Pulling it
--     out takes about a minute with `unzip` and `strings` — it is not a
--     secret and was never meant to be one.
--
--   * With that key and `using (true)`, anyone can read every row in
--     `customers` (names, phone numbers) and `addresses` (where those people
--     live), and can UPDATE or DELETE anything they like.
--
-- This file does NOT fix that. It cannot, and it is worth being precise about
-- why: a correct policy has to say "this row belongs to the person asking",
-- and there is currently no authenticated person to compare against.
-- `loginAs()` writes a customers row and holds the id in memory; it never
-- creates a Supabase Auth session, so `auth.uid()` is null on every request
-- the app makes. Write the correct policies today and the app stops working
-- for everyone, immediately.
--
-- So the real fix is: wire MSG91 → real OTP → a genuine Supabase Auth
-- session, then rewrite these policies against auth.uid(). Until that day,
-- treat the database as world-readable and do not put anything in it you
-- would not publish.
--
-- What this file DOES do is take away the destructive half of that access,
-- which needs no auth and costs the app nothing.
--
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Remove DELETE from every table the app never deletes from
--
-- Audited against the client on 2026-09-14. The whole app issues exactly four
-- delete calls:
--
--     cart_snapshots   src/lib/CartContext.tsx, CheckoutScreen.tsx
--     addresses        src/screens/customer/AddressListScreen.tsx
--     products         src/screens/merchant/MerchantProductEditScreen.tsx
--
-- Everything else below is never deleted by any screen, so allowing DELETE on
-- it buys nothing and risks the obvious: one request wiping `customers`, or
-- quietly erasing the order history a shop's payout is calculated from.
--
-- Split into two policies per table — a permissive one for the operations the
-- app uses, and simply no DELETE policy at all. Postgres denies anything not
-- explicitly allowed once RLS is on, so the absence IS the block.
-- ---------------------------------------------------------------------------

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'customers', 'shops', 'categories',
    'orders', 'order_items', 'order_status_history', 'reviews',
    'push_tokens', 'notification_preferences', 'notification_log',
    'stock_watchers', 'promotions'
  ]
  loop
    -- Drop the catch-all that included DELETE.
    execute format('drop policy if exists "App full access" on %I', tbl);

    -- Re-grant exactly what the app uses, and nothing more. Still wide open
    -- on read and write — see the header — but no longer destructive.
    execute format('drop policy if exists "App read" on %I', tbl);
    execute format('create policy "App read" on %I for select using (true)', tbl);

    execute format('drop policy if exists "App insert" on %I', tbl);
    execute format('create policy "App insert" on %I for insert with check (true)', tbl);

    execute format('drop policy if exists "App update" on %I', tbl);
    execute format('create policy "App update" on %I for update using (true) with check (true)', tbl);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. The three tables that genuinely need DELETE keep it
--
-- Left as the original catch-all rather than split into four policies, so it
-- stays obvious which tables are the deletable ones.
-- ---------------------------------------------------------------------------

do $$
declare
  tbl text;
begin
  foreach tbl in array array['addresses', 'products', 'cart_snapshots']
  loop
    execute format('drop policy if exists "App full access" on %I', tbl);
    execute format(
      'create policy "App full access" on %I for all using (true) with check (true)', tbl
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Make sure the config table is not reachable from the app
--
-- private.app_config holds `dispatch_secret` — the shared password the
-- Postgres triggers and the two Edge Functions use to trust each other. If
-- the client could read it, anyone could call push-send directly and send a
-- notification to every customer in Kovvur.
--
-- It already lives in the `private` schema rather than `public`, which
-- PostgREST does not expose, so this is belt and braces rather than a fix.
-- Revoking explicitly means the protection survives somebody later adding
-- `private` to the exposed-schemas list without thinking about this table.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'private') then
    execute 'revoke all on schema private from anon, authenticated';
    execute 'revoke all on all tables in schema private from anon, authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Check your own work
--
-- Run this afterwards. Every row it returns is a table the app can still
-- delete from, and there should be exactly three: addresses, products,
-- cart_snapshots. Anything else means a policy did not apply.
--
--   select tablename, policyname, cmd
--     from pg_policies
--    where schemaname = 'public'
--      and cmd in ('ALL', 'DELETE')
--    order by tablename;
--
-- And this one lists any table where RLS is off entirely, which should return
-- nothing at all:
--
--   select relname
--     from pg_class
--    where relnamespace = 'public'::regnamespace
--      and relkind = 'r'
--      and not relrowsecurity;
-- ---------------------------------------------------------------------------
