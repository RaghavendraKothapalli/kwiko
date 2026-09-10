export type ShopCategory = 'grocery' | 'food' | 'meat' | 'medicine' | 'fruit_juice';

export interface Shop {
  id: string;
  name: string;
  category: ShopCategory;
  address: string | null;
  is_open: boolean;
  // Only selected in merchant screens — customer queries don't ask for these.
  is_approved?: boolean;
  commission_rate?: number;
  owner_phone?: string;
  opens_at?: string | null;
  closes_at?: string | null;
  tagline?: string | null;
  // Per shop rather than one app-wide constant: a fish market that cleans to
  // order is genuinely slower than a kirana handing over a packet.
  delivery_minutes?: number | null;
  // Denormalised from reviews by a trigger (see 003_catalog.sql), so a shop
  // list does not have to aggregate reviews on every read.
  avg_rating?: number | null;
  rating_count?: number | null;
  // Where the shop physically is, pinned by the owner from the handset while
  // standing in the shop (see 004_location.sql). Null until they do it.
  lat?: number | null;
  lng?: number | null;
}

export interface Customer {
  id: string;
  phone: string;
  full_name: string | null;
  preferred_language: string | null;
}

export interface Address {
  id: string;
  customer_id: string;
  label: string | null;
  full_address: string;
  landmark: string | null;
  is_default: boolean;
  // A GPS pin for this address (see 004_location.sql). The typed address is
  // what a person reads; these are what actually get a rider to the door in
  // a town where half the lanes have no name.
  lat?: number | null;
  lng?: number | null;
  /** Radius of confidence in metres, as the handset reported it. */
  geo_accuracy_m?: number | null;
  /** 'gps' when captured from the device. Null on rows saved by hand. */
  geo_source?: string | null;
}

export interface Product {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  price: number;
  // Struck-through "was" price. null = no offer running on this product.
  mrp: number | null;
  unit: string;
  image_url: string | null;
  is_available: boolean;
  // Global category slug — see src/lib/catalog.ts. Null on rows written
  // before the catalogue migration.
  category?: string | null;
  is_veg?: boolean;
  // Present only on cross-shop queries (home rails, category browse, search),
  // where a card has to say which shop it came from. PostgREST returns a
  // to-one relation as either an object or a one-element array.
  shops?: { name: string } | { name: string }[] | null;
}

// An order as the merchant screens read it — richer than the customer's
// `Order`, because the shop needs the money breakdown to see its payout.
export interface MerchantOrder {
  id: string;
  status: OrderStatus;
  goods_total: number;
  delivery_fee: number;
  commission_amount: number;
  commission_rate_snapshot: number;
  total_amount: number;
  created_at: string;
  order_items?: { quantity: number; product_name_snapshot: string }[];
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export interface Order {
  id: string;
  shop_id: string;
  status: OrderStatus;
  total_amount: number;
  created_at: string;
  // Present on the order-history query so a delivered order can offer
  // "rate this" and show which shop it came from without a second round trip.
  shops?: { name: string } | { name: string }[] | null;
  reviews?: { id: string }[] | null;
}

export interface Review {
  id: string;
  order_id: string;
  shop_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}
