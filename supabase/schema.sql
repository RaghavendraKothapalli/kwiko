-- ============================================================
-- Kovvur Delivery App — Full Database Schema (Supabase / Postgres)
-- Covers the full system (customer, merchant, rider, admin) even
-- though the V1 app build only ships customer + merchant screens.
-- Rider and admin features plug into these same tables later
-- without any schema changes.
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------
-- CUSTOMERS
-- ----------------------------------------------------------
create table customers (
  id uuid primary key default gen_random_uuid(),
  phone text unique not null,
  full_name text,
  preferred_language text default 'te', -- 'te' Telugu, 'en' English
  created_at timestamptz default now()
);

create table addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id) on delete cascade,
  label text, -- 'Home', 'Work', etc.
  full_address text not null,
  landmark text,
  latitude double precision,
  longitude double precision,
  is_default boolean default false,
  created_at timestamptz default now()
);

-- ----------------------------------------------------------
-- SHOPS / MERCHANTS
-- ----------------------------------------------------------
create type shop_category as enum ('grocery', 'food', 'medicine', 'fruit_juice');

create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_phone text unique not null,
  name text not null,
  category shop_category not null,
  address text,
  latitude double precision,
  longitude double precision,
  commission_rate numeric(5,2) not null default 8.00, -- percentage
  is_approved boolean default false, -- admin approval gate
  is_open boolean default true,
  fssai_number text, -- required for 'food' category
  drug_license_number text, -- required for 'medicine' category
  created_at timestamptz default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) on delete cascade,
  name text not null,
  sort_order int default 0
);

create table products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) on delete cascade,
  category_id uuid references categories(id),
  name text not null,
  description text,
  price numeric(10,2) not null,
  unit text default 'pc', -- 'kg', 'pc', 'litre', etc.
  image_url text,
  is_available boolean default true,
  created_at timestamptz default now()
);

-- ----------------------------------------------------------
-- RIDERS (schema ready now, rider app screens come in phase 2)
-- ----------------------------------------------------------
create table riders (
  id uuid primary key default gen_random_uuid(),
  phone text unique not null,
  full_name text not null,
  vehicle_number text,
  driving_license_number text,
  service_area text default 'kovvur', -- 'kovvur' | 'rjy' — keeps rider pools separate
  is_active boolean default true,
  created_at timestamptz default now()
);

-- ----------------------------------------------------------
-- ORDERS
-- ----------------------------------------------------------
create type order_status as enum (
  'placed', 'confirmed', 'preparing', 'ready_for_pickup',
  'picked_up', 'delivered', 'cancelled'
);

create type payment_method as enum ('cod', 'upi');

create table orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id) not null,
  shop_id uuid references shops(id) not null,
  rider_id uuid references riders(id), -- null until assigned (phase 2: auto-assign)
  address_id uuid references addresses(id) not null,
  status order_status not null default 'placed',
  payment_method payment_method not null default 'cod',
  goods_total numeric(10,2) not null,
  delivery_fee numeric(10,2) not null default 20.00,
  platform_fee numeric(10,2) not null default 0.00, -- phase 2, currently 0
  commission_rate_snapshot numeric(5,2) not null, -- copied from shop at order time
  commission_amount numeric(10,2) not null,
  discount_amount numeric(10,2) default 0.00,
  total_amount numeric(10,2) not null,
  notes text,
  created_at timestamptz default now()
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  product_id uuid references products(id),
  product_name_snapshot text not null, -- in case product is edited/deleted later
  quantity int not null default 1,
  unit_price numeric(10,2) not null,
  line_total numeric(10,2) not null
);

-- This table is what actually powers the live order-tracking screen
create table order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  status order_status not null,
  changed_at timestamptz default now(),
  changed_by text -- 'shop' | 'rider' | 'customer' | 'system'
);

-- ----------------------------------------------------------
-- PAYMENTS, REFUNDS, REVIEWS, COMPLAINTS
-- ----------------------------------------------------------
create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  method payment_method not null,
  razorpay_payment_id text, -- null for COD
  amount numeric(10,2) not null,
  status text default 'pending', -- 'pending' | 'paid' | 'failed'
  created_at timestamptz default now()
);

create table refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  reason text not null,
  amount numeric(10,2) not null,
  absorbed_by text not null, -- 'shop' | 'platform' | 'customer'
  status text default 'pending',
  created_at timestamptz default now()
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  customer_id uuid references customers(id),
  shop_id uuid references shops(id),
  rating int check (rating between 1 and 5),
  comment text,
  created_at timestamptz default now()
);

create table complaints (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id),
  customer_id uuid references customers(id),
  subject text not null,
  description text,
  status text default 'open', -- 'open' | 'resolved'
  created_at timestamptz default now()
);

-- ----------------------------------------------------------
-- Helpful indexes
-- ----------------------------------------------------------
create index idx_orders_customer on orders(customer_id);
create index idx_orders_shop on orders(shop_id);
create index idx_orders_status on orders(status);
create index idx_products_shop on products(shop_id);
create index idx_status_history_order on order_status_history(order_id);
