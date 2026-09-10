-- ============================================================
-- Kwiko — 003: product categories, the Meat & Fish and Food
-- verticals, shop ratings, and seed catalogues.
--
-- Safe to run more than once. Run the WHOLE file in the Supabase
-- SQL editor (Database -> SQL editor -> New query -> paste -> Run).
--
-- Re-running is safe. The seed section only ADDS products its three
-- demo shops are missing; it never overwrites one you have edited
-- and never deletes anything. The demo shops themselves are inserted
-- once and then left alone. Sri Lakshmi Grocery Store is never
-- touched apart from filling in its products' categories.
--
-- Two consequences of matching on name, so they don't surprise you:
-- a seeded product you DELETE comes back on the next run, and one
-- you RENAME is treated as missing, so the original name is added
-- back alongside your renamed copy.
--
-- Removing a demo shop entirely takes three statements, because
-- orders reference shops with no cascade, and complaints reference
-- orders with no cascade. In this order, for one owner_phone:
--
--   delete from complaints where order_id in
--     (select o.id from orders o join shops s on s.id = o.shop_id
--       where s.owner_phone = '+919000000101');
--   delete from orders where shop_id in
--     (select id from shops where owner_phone = '+919000000101');
--   delete from shops where owner_phone = '+919000000101';
--
-- (order_items, order_status_history, payments, refunds and reviews
-- all cascade from orders; products cascade from the shop.)
-- ============================================================


-- ------------------------------------------------------------
-- 1. Shops: widen the vertical, add ratings and a delivery time
-- ------------------------------------------------------------

-- shop_category was a Postgres enum, which makes adding a vertical a
-- migration every time. Text plus a check constraint gives the same
-- protection against typos while letting the list grow in one line.
do $kwiko$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'shops'
      and column_name = 'category' and udt_name = 'shop_category'
  ) then
    alter table shops alter column category type text using category::text;
  end if;
end
$kwiko$;

alter table shops drop constraint if exists shops_category_check;
alter table shops add constraint shops_category_check
  check (category in ('grocery', 'food', 'meat', 'medicine', 'fruit_juice'));

alter table shops add column if not exists delivery_minutes int not null default 20;

-- Ratings are denormalised onto the shop rather than aggregated on every
-- read: the shop list and every product card want a rating, and a join
-- against reviews on each of those is the query that gets slow first.
alter table shops add column if not exists avg_rating numeric(3,2) not null default 0;
alter table shops add column if not exists rating_count int not null default 0;

create or replace function kwiko_refresh_shop_rating()
returns trigger
language plpgsql
as $kwiko$
declare
  target uuid;
begin
  target := coalesce(new.shop_id, old.shop_id);
  if target is null then
    return null;
  end if;
  update shops s
     set avg_rating = coalesce(
           (select round(avg(r.rating)::numeric, 2) from reviews r where r.shop_id = target), 0),
         rating_count = (select count(*) from reviews r where r.shop_id = target)
   where s.id = target;
  return null;
end
$kwiko$;

drop trigger if exists trg_reviews_shop_rating on reviews;
create trigger trg_reviews_shop_rating
after insert or update or delete on reviews
for each row execute function kwiko_refresh_shop_rating();

-- Backfill for any reviews that already exist.
update shops s
   set avg_rating = coalesce(agg.avg_rating, 0),
       rating_count = coalesce(agg.n, 0)
  from (
    select shop_id, round(avg(rating)::numeric, 2) as avg_rating, count(*) as n
      from reviews group by shop_id
  ) agg
 where agg.shop_id = s.id;


-- ------------------------------------------------------------
-- 2. Products: a category slug and a veg / non-veg mark
-- ------------------------------------------------------------

-- The original schema had a per-shop `categories` table. That cannot answer
-- "show me all chicken in Kovvur", because each shop's categories are its
-- own rows. A flat slug on the product is what makes cross-shop browsing
-- possible, so that is what the app reads. The old table is left alone.
alter table products add column if not exists category text;

-- Every restaurant listing in India needs this mark, and a meat vertical
-- makes it non-negotiable. Default true because groceries mostly are.
alter table products add column if not exists is_veg boolean not null default true;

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
    'medicine'
  ));

create index if not exists idx_products_category on products (category);
create index if not exists idx_products_available on products (shop_id, is_available);


-- ------------------------------------------------------------
-- 3. Backfill categories on products that already exist
-- ------------------------------------------------------------
-- Best-effort keyword match so the existing grocery catalogue lands in the
-- right tiles immediately.
--
-- Two rules here matter:
--  - Home care is tested FIRST, because "washing powder" and "tooth paste"
--    would otherwise be caught by the oil/masala branch's spice words and
--    filed under cooking oil.
--  - Anything that matches nothing is deliberately left NULL rather than
--    swept into 'staples'. A wrong category is worse than no category: the
--    merchant catalogue flags uncategorised products so the owner can fix
--    them, and it can only do that if they are actually null.
update products p
   set category = case
     -- \m and \M are Postgres word boundaries. They matter more than they
     -- look: without them "Toilet paper" matches the bare token `oil` and
     -- lands in Cooking Oil, "Salted peanuts" matches `salt` and lands in
     -- Staples, and "Dalda vanaspati" matches `dal`.
     when p.name ~* '(soap|deterg|shampoo|toothpaste|tooth paste|brush|phenyl|wash|clean|tissue|napkin|toilet|paper|broom|\m(surf|vim|colin|rin|harpic|lizol)\M)' then 'homecare'
     -- Eggs and bread get their own slugs rather than being swept into dairy,
     -- so they match the chips a grocery shop is actually offered in the
     -- merchant editor (see PICKER_EXTRAS in src/lib/catalog.ts).
     -- \meggs?\M so "Eggplant" is not filed as eggs.
     when p.name ~* '\meggs?\M' then 'eggs'
     when p.name ~* '\m(bread|bun|buns|rusk|toast)\M' then 'bakery'
     when p.name ~* '\m(milk|curd|paneer|butter|cheese|dahi|yogurt|lassi)\M' then 'dairy'
     -- Oil runs before staples so "Rice bran oil" is not caught by `rice`.
     when p.name ~* '(\m(oil|ghee|masala|spice|nune|karam|jeera|dhania|vanaspati|dalda)\M|turmeric|chilli|mirchi|paste)' then 'oil'
     when p.name ~* '\m(rice|dal|atta|flour|sugar|salt|rava|maida|pappu|biyyam|wheat|poha|sooji)\M' then 'staples'
     -- Snacks runs before veg so "Apple juice" and "Banana chips" are not
     -- caught by `apple` and `banana`.
     when p.name ~* '(biscuit|chips|chocolate|namkeen|juice|soda|cola|snack|water|tea|coffee|peanut|kurkure|mixture|wafer)' then 'snacks'
     when p.name ~* '(onion|tomato|potato|banana|apple|vegetable|fruit|leaf|greens|kura|brinjal|eggplant|lemon|ginger|garlic|coriander|curry leaves)' then 'veg'
     else null
   end
  from shops s
 where s.id = p.shop_id
   and p.category is null
   and s.category = 'grocery';


-- ------------------------------------------------------------
-- 4. Seed the Meat & Fish and Food verticals
-- ------------------------------------------------------------
-- These give the two new verticals something real to render. See the header
-- for how to remove one — a bare `delete from shops` fails on the foreign
-- key from orders once the shop has taken any.

insert into shops (owner_phone, name, category, address, tagline,
                   is_approved, is_open, opens_at, closes_at,
                   commission_rate, delivery_minutes)
values
  ('+919000000101', 'Kovvur Chicken & Mutton Center', 'meat',
   'Bus Stand Road, Kovvur', 'Cut fresh after you order — never pre-packed',
   true, true, '06:00', '21:00', 8.00, 25),
  ('+919000000102', 'Godavari Fish Market', 'meat',
   'Near Godavari Bridge, Kovvur', 'River and sea catch, cleaned the way you ask',
   true, true, '05:30', '20:00', 8.00, 30),
  ('+919000000103', 'Sri Annapurna Tiffins & Meals', 'food',
   'Main Road, Kovvur', 'Tiffins from 6am, biryani from noon',
   true, true, '06:00', '22:00', 10.00, 20)
-- do nothing, not do update: once these shops exist they belong to whoever
-- is running them, and a second run of this file must not revert a name,
-- a tagline or an opening time somebody changed in merchant mode.
on conflict (owner_phone) do nothing;

-- Nothing is deleted here. The inserts below add only the products a demo
-- shop is missing, so this file tops a catalogue up rather than replacing it.
--
-- Two reasons it works this way. First, order_items holds a foreign key to
-- products with no ON DELETE clause, so deleting a product that has ever
-- been ordered raises 23503 — and because the SQL editor runs this file as
-- one transaction, that single row would roll back the ENTIRE migration.
-- Second, you will be editing these shops in merchant mode to test with, and
-- a re-run must not quietly undo a price you changed. To start a demo shop
-- over, delete the shop itself (see the header) and run this again.

-- ---- Chicken & mutton ----
insert into products (shop_id, name, description, price, mrp, unit, category, is_veg, is_available)
select s.id, v.name, v.descr, v.price, v.mrp, v.unit, v.category, false, v.avail
  from shops s,
  (values
    ('Chicken curry cut',       'With skin, medium pieces',           240.00, 265.00, 'kg',   'chicken', true),
    ('Chicken skinless cut',    'Skin removed, curry pieces',         265.00, null,   'kg',   'chicken', true),
    ('Chicken boneless',        'Breast and thigh, cubed',            360.00, 395.00, 'kg',   'chicken', true),
    ('Country chicken',         'Natu kodi, whole or cut',            520.00, null,   'kg',   'chicken', true),
    ('Chicken legs',            'Whole leg pieces',                   280.00, null,   'kg',   'chicken', true),
    ('Chicken lollipop',        'Frenched wings, 10 pcs',             220.00, null,   'pack', 'chicken', true),
    ('Chicken keema',           'Fresh mince',                        300.00, null,   'kg',   'chicken', true),
    ('Chicken liver',           'Kaleji, cleaned',                    160.00, null,   'kg',   'chicken', true),
    ('Whole chicken',           'Dressed, with skin',                 220.00, null,   'kg',   'chicken', true),
    ('Mutton curry cut',        'Goat, bone-in curry pieces',         840.00, 890.00, 'kg',   'mutton',  true),
    ('Mutton boneless',         'Goat, cubed',                        980.00, null,   'kg',   'mutton',  true),
    ('Mutton keema',            'Goat mince',                         880.00, null,   'kg',   'mutton',  true),
    ('Mutton liver',            'Cleaned, sliced',                    560.00, null,   'kg',   'mutton',  true),
    ('Mutton paya',             'Trotters, cleaned for soup',         420.00, null,   'kg',   'mutton',  true),
    ('Mutton chops',            'Rib chops',                          960.00, null,   'kg',   'mutton',  true),
    ('Natu kodi eggs',          'Country eggs, 6 pcs',                 90.00, null,   'pack', 'eggs',    true),
    ('Farm eggs tray',          '30 eggs',                            210.00, 230.00, 'tray', 'eggs',    true),
    ('Farm eggs',               '6 pcs',                               48.00, null,   'pack', 'eggs',    true)
  ) as v(name, descr, price, mrp, unit, category, avail)

 where s.owner_phone = '+919000000101'
   and not exists (
     select 1 from products p where p.shop_id = s.id and p.name = v.name
   );

-- ---- Fish, prawns and crab ----
insert into products (shop_id, name, description, price, mrp, unit, category, is_veg, is_available)
select s.id, v.name, v.descr, v.price, v.mrp, v.unit, v.category, false, v.avail
  from shops s,
  (values
    ('Rohu',                'Bocha — river fish, cleaned and cut',   260.00, 285.00, 'kg', 'fish',    true),
    ('Katla',               'Bochu — river fish, steaks',            240.00, null,   'kg', 'fish',    true),
    ('Korameenu',           'Murrel — Godavari favourite',           700.00, null,   'kg', 'fish',    true),
    ('Tilapia',             'Cleaned whole or cut',                  180.00, 200.00, 'kg', 'fish',    true),
    ('Vanjaram steaks',     'Seer fish, thick steaks',               900.00, null,   'kg', 'fish',    true),
    ('Chanduva',            'Pomfret, whole',                        680.00, null,   'kg', 'fish',    true),
    ('Bangda',              'Mackerel, cleaned',                     220.00, null,   'kg', 'fish',    true),
    ('Pulasa',              'Godavari hilsa — July to August only',  2400.00, null,  'kg', 'fish',    false),
    ('Kanava',              'Squid, cleaned rings',                  420.00, null,   'kg', 'fish',    true),
    ('Royyalu small',       'Small prawns, deveined',                380.00, 410.00, 'kg', 'prawns',  true),
    ('Royyalu jumbo',       'Large prawns, deveined',                640.00, null,   'kg', 'prawns',  true),
    ('Tiger prawns',        'Head-on, cleaned',                      780.00, 840.00, 'kg', 'prawns',  true),
    ('Peethalu',            'Mud crab, live weight',                 520.00, null,   'kg', 'crab',    true),
    ('Sea crab',            'Cleaned, cut',                          460.00, null,   'kg', 'crab',    true),
    ('Endu chepalu',        'Dry fish, sun dried',                   380.00, null,   'kg', 'dryfish', true),
    ('Endu royyalu',        'Dry prawns',                            520.00, null,   'kg', 'dryfish', true)
  ) as v(name, descr, price, mrp, unit, category, avail)

 where s.owner_phone = '+919000000102'
   and not exists (
     select 1 from products p where p.shop_id = s.id and p.name = v.name
   );

-- ---- Tiffins, biryani, curries ----
insert into products (shop_id, name, description, price, mrp, unit, category, is_veg, is_available)
select s.id, v.name, v.descr, v.price, v.mrp, v.unit, v.category, v.veg, true
  from shops s,
  (values
    ('Idli',                 '4 pieces with chutney and sambar',  40.00, null,   'plate', 'tiffins',  true),
    ('Vada',                 '2 pieces with chutney',             40.00, null,   'plate', 'tiffins',  true),
    ('Plain dosa',           'With chutney and sambar',           50.00, null,   'plate', 'tiffins',  true),
    ('Masala dosa',          'Potato filling',                    80.00, 90.00,  'plate', 'tiffins',  true),
    ('Pesarattu',            'Green gram dosa with upma',         70.00, null,   'plate', 'tiffins',  true),
    ('Upma',                 'With chutney',                      45.00, null,   'plate', 'tiffins',  true),
    ('Poori',                '2 pieces with kurma',               60.00, null,   'plate', 'tiffins',  true),
    ('Veg meals',            'Unlimited rice, 3 curries, rasam',  130.00, null,  'plate', 'curries',  true),
    ('Non-veg meals',        'Meals with chicken curry',          190.00, 210.00, 'plate', 'curries', false),
    ('Chicken curry',        'Andhra style, 4 pieces',            200.00, null,  'bowl',  'curries',  false),
    ('Gongura chicken',      'Sorrel leaf chicken',               240.00, null,  'bowl',  'curries',  false),
    ('Fish pulusu',          'Tamarind fish curry',               220.00, null,  'bowl',  'curries',  false),
    ('Curd rice',            'With pickle',                        70.00, null,  'plate', 'curries',  true),
    ('Chicken biryani',      'Single, with raita and salan',      190.00, 220.00, 'plate', 'biryani', false),
    ('Mutton biryani',       'Single, with raita and salan',      280.00, null,  'plate', 'biryani',  false),
    ('Veg biryani',          'Single, with raita',                150.00, null,  'plate', 'biryani',  true),
    ('Egg biryani',          'Single, 2 eggs',                    160.00, null,  'plate', 'biryani',  false),
    ('Chicken 65',           'Boneless, 8 pieces',                180.00, 200.00, 'plate', 'fastfood', false),
    ('Chicken fried rice',   'With gravy',                        160.00, null,  'plate', 'fastfood', false),
    ('Veg noodles',          'Hakka style',                       120.00, null,  'plate', 'fastfood', true),
    ('Bobbatlu',             '2 pieces',                           60.00, null,  'pack',  'sweets',   true),
    ('Double ka meetha',     'Single serve',                       80.00, null,  'bowl',  'sweets',   true),
    ('Laddu',                '2 pieces',                           50.00, null,  'pack',  'sweets',   true),
    ('Filter coffee',        'Strong, with milk',                  25.00, null,  'cup',   'drinks',   true),
    ('Majjiga',              'Spiced buttermilk',                  20.00, null,  'glass', 'drinks',   true),
    ('Lassi',                'Sweet, thick',                       50.00, null,  'glass', 'drinks',   true)
  ) as v(name, descr, price, mrp, unit, category, veg)

 where s.owner_phone = '+919000000103'
   and not exists (
     select 1 from products p where p.shop_id = s.id and p.name = v.name
   );


-- ------------------------------------------------------------
-- 5. What you should see afterwards
-- ------------------------------------------------------------
select s.name,
       s.category as vertical,
       s.delivery_minutes,
       count(p.id) as products,
       count(p.mrp) filter (where p.mrp > p.price) as on_offer
  from shops s
  left join products p on p.shop_id = s.id
 group by s.id, s.name, s.category, s.delivery_minutes
 order by s.category, s.name;
