import { supabase } from './supabase';
import { Product } from './types';

// What to put in front of a customer who has already decided to buy.
//
// Two places ask for this and they want opposite things, which is why there
// are two functions rather than one with a flag:
//
//  - THE CART is locked to one shop. Suggesting a product from another shop
//    there is actively hostile: tapping ADD would either wipe the basket or
//    throw an "are you sure" alert at someone who is one tap from checkout.
//    So cart suggestions are same-shop, always.
//  - THE TRACKING SCREEN is normally reached straight after checkout, with an
//    emptied cart, so its rails range across every shop in town. It is also
//    reachable from order history, where a basket may still exist — that case
//    is covered by ProductCard's own cross-shop confirm rather than here.
//
// Ordering is deliberate in both: what this customer has actually bought
// before beats what is merely popular, because a repeat purchase is the
// highest-confidence signal a small app has. Kovvur is one town — the same
// households order the same dal and the same milk every week.

/** The column list every product-card query needs. Kept here so the rails,
 *  the cart and the tracking screen cannot drift into asking for different
 *  shapes of the same row. */
const PRODUCT_SELECT =
  'id, shop_id, name, description, price, mrp, unit, image_url, is_available, ' +
  'category, is_veg, duration_minutes, shops!inner(name, is_approved)';

/** How far back "popular" looks. Long enough to have data in a town doing a
 *  few dozen orders a day, short enough that a festival week does not define
 *  the storefront for a month. */
const POPULAR_DAYS = 21;
const POPULAR_ORDER_CAP = 150;

const sinceIso = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

/** PostgREST returns a to-one relation as an object OR a one-element array
 *  depending on the query shape, so every read of `shops` goes through this. */
const uniq = (ids: string[]) => Array.from(new Set(ids));

interface OrderRow {
  id: string;
  shop_id: string;
}

/**
 * Product ids this customer has bought before, most recently first.
 * Returns [] for a signed-out customer rather than throwing — every caller
 * treats "no suggestions" as a perfectly good answer.
 */
async function boughtBefore(customerId: string | null, shopId?: string): Promise<string[]> {
  if (!customerId) return [];

  let orderQuery = supabase
    .from('orders')
    .select('id, shop_id')
    .eq('customer_id', customerId)
    // A cancelled order is not something to invite anyone to repeat.
    .neq('status', 'cancelled')
    .order('created_at', { ascending: false })
    .limit(20);

  if (shopId) orderQuery = orderQuery.eq('shop_id', shopId);

  const { data: orders, error } = await orderQuery;
  if (error) {
    console.error('[suggestions] order history failed:', error.message);
    return [];
  }

  const orderIds = ((orders ?? []) as OrderRow[]).map((o) => o.id);
  if (orderIds.length === 0) return [];

  const { data: items, error: itemErr } = await supabase
    .from('order_items')
    .select('order_id, product_id')
    .in('order_id', orderIds)
    .not('product_id', 'is', null);

  if (itemErr) {
    console.error('[suggestions] order items failed:', itemErr.message);
    return [];
  }

  // Keep the newest order's items first — `.in()` gives no ordering promise.
  const rank = new Map(orderIds.map((id, i) => [id, i]));
  const rows = [...((items ?? []) as { order_id: string; product_id: string | null }[])]
    .sort((a, b) => (rank.get(a.order_id) ?? 999) - (rank.get(b.order_id) ?? 999));

  return uniq(rows.map((r) => r.product_id).filter(Boolean) as string[]);
}

/**
 * Product ids ordered most often across the town lately, most-ordered first.
 * Tallied on the client because PostgREST has no GROUP BY — the alternative
 * is a database view, which is worth doing once this is more than a few
 * hundred rows a week but is not worth a migration today.
 */
async function popularIds(shopId?: string): Promise<string[]> {
  let orderQuery = supabase
    .from('orders')
    .select('id, shop_id')
    .neq('status', 'cancelled')
    .gte('created_at', sinceIso(POPULAR_DAYS))
    .order('created_at', { ascending: false })
    .limit(POPULAR_ORDER_CAP);

  if (shopId) orderQuery = orderQuery.eq('shop_id', shopId);

  const { data: orders, error } = await orderQuery;
  if (error) {
    console.error('[suggestions] popular orders failed:', error.message);
    return [];
  }

  const orderIds = ((orders ?? []) as OrderRow[]).map((o) => o.id);
  if (orderIds.length === 0) return [];

  const { data: items, error: itemErr } = await supabase
    .from('order_items')
    .select('product_id, quantity')
    .in('order_id', orderIds)
    .not('product_id', 'is', null);

  if (itemErr) {
    console.error('[suggestions] popular items failed:', itemErr.message);
    return [];
  }

  const tally = new Map<string, number>();
  for (const row of (items ?? []) as { product_id: string | null; quantity: number }[]) {
    if (!row.product_id) continue;
    // Count ORDERS, not units. One person buying twelve eggs is not twelve
    // votes for eggs, and unit-weighting quietly promotes whatever is sold
    // by the piece over whatever is sold by the kilo.
    tally.set(row.product_id, (tally.get(row.product_id) ?? 0) + 1);
  }

  return [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Fetch products by id and return them in the id order given — `.in()` does
 *  not preserve it, and the whole point of the ranking is the order. */
async function productsInOrder(ids: string[], shopId?: string): Promise<Product[]> {
  if (ids.length === 0) return [];
  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .in('id', ids)
    .eq('is_available', true)
    .eq('shops.is_approved', true);

  // The cart rail's same-shop rule was resting entirely on where the ids came
  // from. One clause makes it structural: a mis-ranked id from another shop
  // now cannot reach a cart rail at all, rather than reaching it and offering
  // to wipe the basket.
  if (shopId) query = query.eq('shop_id', shopId);

  const { data, error } = await query;

  if (error) {
    console.error('[suggestions] product fetch failed:', error.message);
    return [];
  }
  const byId = new Map(
    ((data ?? []) as unknown as Product[]).map((p) => [p.id, p])
  );
  return ids.map((id) => byId.get(id)).filter(Boolean) as Product[];
}

/**
 * What else to offer someone standing in the cart.
 *
 * Same shop only — see the note at the top of this file. Ranked: things they
 * have bought from this shop before, then this shop's best sellers, then
 * whatever else it stocks so a brand-new shop still fills the rail.
 */
export async function fetchCartSuggestions({
  shopId,
  customerId,
  excludeIds,
  limit = 10,
}: {
  shopId: string;
  customerId: string | null;
  excludeIds: string[];
  limit?: number;
}): Promise<Product[]> {
  const skip = new Set(excludeIds);

  const [mine, popular] = await Promise.all([
    boughtBefore(customerId, shopId),
    popularIds(shopId),
  ]);

  const ranked: string[] = [];
  const push = (id: string) => {
    if (!skip.has(id) && !ranked.includes(id)) ranked.push(id);
  };
  mine.forEach(push);
  popular.forEach(push);

  // Over-fetch: some ranked ids will have gone out of stock since they were
  // last ordered, and those drop out in productsInOrder rather than here.
  const picked = await productsInOrder(ranked.slice(0, limit * 2), shopId);

  // A shop with no order history at all still deserves a rail, so fall back
  // to its live catalogue.
  if (picked.length < limit) {
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('shop_id', shopId)
      .eq('is_available', true)
      .eq('shops.is_approved', true)
      .order('created_at', { ascending: false })
      .limit(limit * 4);

    if (error) console.error('[suggestions] catalogue fallback failed:', error.message);

    // Offers first — and "on offer" here means an mrp exists to strike out,
    // which is this codebase's own definition everywhere else. Ordering by
    // mrp in SQL, as this once did, sorts by LIST PRICE, so a new shop's rail
    // opened with its most expensive stock and called it an offer.
    const rows = [...((data ?? []) as unknown as Product[])].sort((a, b) => {
      const aOffer = a.mrp != null && a.mrp > a.price ? 0 : 1;
      const bOffer = b.mrp != null && b.mrp > b.price ? 0 : 1;
      return aOffer - bOffer;
    });

    const have = new Set(picked.map((p) => p.id));
    for (const p of rows) {
      if (picked.length >= limit) break;
      if (skip.has(p.id) || have.has(p.id)) continue;
      picked.push(p);
      have.add(p.id);
    }
  }

  return picked.slice(0, limit);
}

export interface NextOrderSuggestions {
  /** Things this customer has bought before, anywhere in town. */
  again: Product[];
  /** What Kovvur is ordering right now. */
  popular: Product[];
}

/**
 * What to offer someone watching an order arrive. Cross-shop, because the
 * cart is empty at this point and nothing can be clobbered.
 *
 * The two groups are returned separately rather than merged: "you bought
 * this before" and "this is selling well" are different promises, and a rail
 * that silently mixes them can make neither honestly.
 */
export async function fetchNextOrderSuggestions({
  customerId,
  excludeIds = [],
  limit = 10,
}: {
  customerId: string | null;
  excludeIds?: string[];
  limit?: number;
}): Promise<NextOrderSuggestions> {
  const skip = new Set(excludeIds);

  const [mineIds, popIds] = await Promise.all([boughtBefore(customerId), popularIds()]);

  const againIds = mineIds.filter((id) => !skip.has(id)).slice(0, limit);
  // Never show the same card in both rails — a customer seeing one product
  // twice on one screen reads it as a bug, not as two recommendations.
  const usedIds = new Set(againIds);
  const popularOnly = popIds
    .filter((id) => !skip.has(id) && !usedIds.has(id))
    .slice(0, limit);

  const [again, popular] = await Promise.all([
    productsInOrder(againIds),
    productsInOrder(popularOnly),
  ]);

  return { again, popular };
}
