-- 005_tracking.sql — the tip a customer adds from the tracking screen.
--
-- Run this once in the Supabase SQL editor. It is idempotent: running it
-- twice does nothing the second time.
--
-- WHY IT IS ITS OWN COLUMN, AND NOT ADDED TO total_amount.
-- total_amount is the basis every money figure in the merchant app is built
-- on: goods_total, commission_amount and the shop's payout all reconcile
-- against it. A tip belongs to the delivery partner and to nobody else — fold
-- it into total_amount and Kwiko would be charging the shop commission on a
-- gratuity the shop never saw. So it sits beside the order total, and the
-- tracking screen adds the two together only where it prints what the
-- customer hands over at the door.
--
-- The app is written to survive this migration NOT having been run: the tip
-- section simply does not appear. Nothing else on the tracking screen depends
-- on it. Delivery instructions reuse orders.notes, which has existed since
-- schema.sql, so they need no migration at all.

alter table orders
  add column if not exists tip_amount numeric(10,2) not null default 0;

comment on column orders.tip_amount is
  'Gratuity for the delivery partner, added by the customer after the order '
  'was placed. Never part of total_amount and never commissionable.';
