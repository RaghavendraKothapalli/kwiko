import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { CartItem, Product } from './types';
import { useAuth } from './AuthContext';
import { supabase } from './supabase';

// Mirrors the live cart into `cart_snapshots` so the abandoned-cart reminder
// (supabase/functions/notification-cron) has something server-side to read —
// the cart itself stays exactly what it always was, in-memory state below,
// this is a write-only echo of it. Debounced so a run of +/- taps produces
// one write a second and a half after the customer stops, not one per tap.
//
// Takes an AbortSignal because the debounce alone is not enough: it only
// cancels a PENDING timer, not a request already sent. Add an item (upsert
// queued), wait past the 1.5s debounce so that request is in flight, then
// immediately clear the cart at checkout (delete queued) — on a slow
// connection the delete can resolve before the earlier, slower upsert does,
// and the upsert landing last would resurrect a "you left items in your
// cart" row for an order that was already placed. Aborting the previous
// in-flight call whenever a new one is dispatched means only the newest
// call — matching the newest state — is ever allowed to land.
async function syncCartSnapshot(
  customerId: string,
  shopId: string | null,
  items: CartItem[],
  signal: AbortSignal
) {
  if (items.length === 0) {
    const { error } = await supabase
      .from('cart_snapshots')
      .delete()
      .eq('customer_id', customerId)
      .abortSignal(signal);
    if (error && !signal.aborted) console.error('[CartContext] snapshot clear failed:', error.message);
    return;
  }
  const { error } = await supabase
    .from('cart_snapshots')
    .upsert(
      {
        customer_id: customerId,
        shop_id: shopId,
        items: items.map((i) => ({ product_id: i.product.id, name: i.product.name, quantity: i.quantity })),
        item_count: items.reduce((sum, i) => sum + i.quantity, 0),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'customer_id' }
    )
    .abortSignal(signal);
  // An aborted request rejects/errors by design — that is this function
  // doing its job, not a failure worth logging.
  if (error && !signal.aborted) console.error('[CartContext] snapshot sync failed:', error.message);
}

interface CartContextType {
  items: CartItem[];
  shopId: string | null;
  addItem: (product: Product, shopId: string) => void;
  removeItem: (productId: string) => void;
  // Drops the whole line regardless of quantity — the cart screen's
  // "remove" needs this, where tapping − eleven times is not a UI.
  removeLine: (productId: string) => void;
  // True when adding from this shop would clear what is already in the cart.
  // The Home rails are cross-shop by construction, so a card there has to be
  // able to ask before it throws the basket away.
  wouldSwitchShop: (nextShopId: string) => boolean;
  clearCart: () => void;
  total: number;
  count: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [shopId, setShopId] = useState<string | null>(null);
  const { customerId } = useAuth();
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Aborts whichever sync call is currently in flight the moment a newer one
  // is dispatched — see syncCartSnapshot's own comment for the race this
  // closes.
  const syncAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!customerId) return;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncAbort.current?.abort();
      const controller = new AbortController();
      syncAbort.current = controller;
      syncCartSnapshot(customerId, shopId, items, controller.signal);
    }, 1500);
    return () => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, shopId, items]);

  const addItem = (product: Product, newShopId: string) => {
    // Enforce one shop per cart — mixing categories/shops into one basket
    // breaks fulfillment (see architecture notes), so switching shops clears cart.
    if (shopId && shopId !== newShopId) {
      setItems([{ product, quantity: 1 }]);
      setShopId(newShopId);
      return;
    }
    setShopId(newShopId);
    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const removeItem = (productId: string) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === productId);
      if (existing && existing.quantity > 1) {
        return prev.map((i) =>
          i.product.id === productId ? { ...i, quantity: i.quantity - 1 } : i
        );
      }
      const next = prev.filter((i) => i.product.id !== productId);
      // Same rule as removeLine below: emptying the cart releases the shop
      // lock. This path is the one a customer actually takes — tapping − on
      // the last unit until the stepper turns back into ADD — and it used to
      // leave `shopId` pointing at a shop with nothing in the basket. The
      // cart then behaved as though it were still committed to that shop:
      // the empty-cart suggestion rails refuse to load while a shop is set,
      // so the screen stayed blank for the rest of the session, and the next
      // shop's first item would ask "switch shops?" against an empty cart.
      if (next.length === 0) setShopId(null);
      return next;
    });
  };

  const wouldSwitchShop = (nextShopId: string) =>
    items.length > 0 && shopId != null && shopId !== nextShopId;

  const removeLine = (productId: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.product.id !== productId);
      // Emptying the cart this way has to release the shop lock too, or the
      // next shop's first item silently "switches shops" against an empty cart.
      if (next.length === 0) setShopId(null);
      return next;
    });
  };

  const clearCart = () => {
    setItems([]);
    setShopId(null);
  };

  const total = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const count = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items, shopId, addItem, removeItem, removeLine,
        wouldSwitchShop, clearCart, total, count,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
