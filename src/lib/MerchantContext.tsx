import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { Shop } from './types';
import { registerForPushNotifications } from './notifications';

// Holds the shop the merchant is currently running, so every merchant tab
// reads one shared copy instead of re-fetching it four times. The
// open/closed switch lives here too: it writes to the database and updates
// local state optimistically, because a shop owner tapping "closed" at
// 10pm should see it flip instantly, not after a round trip.
interface MerchantContextValue {
  shopId: string;
  shop: Shop | null;
  loading: boolean;
  /** The shop id genuinely matches no row. Permanent; retrying will not help. */
  notFound: boolean;
  /** The lookup failed. Transient; a retry is exactly the right response. */
  loadFailed: boolean;
  /**
   * `silent` re-reads the shop WITHOUT touching notFound/loadFailed. Used by
   * writes that only want to confirm what landed: a verification read is not
   * a load, and letting one fail the shell would throw a merchant out of an
   * app that is working perfectly well.
   */
  refreshShop: (options?: { silent?: boolean }) => Promise<void>;
  setShopOpen: (open: boolean) => Promise<void>;
}

const MerchantContext = createContext<MerchantContextValue | undefined>(undefined);

export function MerchantProvider({
  shopId,
  children,
}: {
  shopId: string;
  children: React.ReactNode;
}) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  // Only the newest in-flight is_open write may touch local state. Two taps in
  // quick succession are two separate HTTP requests with no ordering
  // guarantee, so the older one can land last — and because both SUCCEED,
  // neither error path fires to correct it. The shop then shows Open on the
  // owner's phone while customers see it closed all evening.
  const openWriteId = useRef(0);

  // Reads need ordering for the same reason writes did, and the open/closed
  // switch shares a screen with two bare refreshShop() callers (focus and
  // pull-to-refresh). A refresh issued BEFORE a write commits returns the old
  // row AFTER it, and the last setShop wins: the switch springs back to Open
  // while the database says closed. Same "a whole town can order from this
  // shop tonight" consequence as the write race, reached through the read.
  const readId = useRef(0);
  // What has actually been APPLIED, which is a different question from what
  // has been issued. Discarding on "a newer read was issued" threw away a
  // fast good read whenever a slower one had already started — and since
  // every launch overlaps two reads, that left the dashboard rendering with a
  // null shop: blank header, and an open shop announcing itself as CLOSED on
  // the one control that decides whether the town can order tonight.
  const appliedId = useRef(0);

  const refreshShop = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    const id = (readId.current += 1);
    const { data, error } = await supabase
      .from('shops')
      .select(
        // delivery_minutes has to be here: the settings form seeds its field
        // from this row, so leaving it out made the field always read the
        // default and every save silently reset the shop's real value.
        // lat/lng for the same reason: the settings form seeds its pin from
        // this row, and a column missing from the select reads as null, which
        // the form would then happily write back over a real value.
        'id, name, category, address, is_open, is_approved, commission_rate, owner_phone, opens_at, closes_at, tagline, delivery_minutes, slot_capacity, avg_rating, rating_count, lat, lng'
      )
      .eq('id', shopId)
      .maybeSingle();

    // A network failure and a genuinely missing row are completely different
    // situations and used to collapse into one flag. The shell renders
    // "Shop not found" for it, whose only action is to go back — so a shop
    // owner with a live catalogue and pending orders, on a connection that
    // dropped for a second, was told their shop no longer exists, with no
    // retry anywhere in the app short of force-quitting.
    // A silent read may only ever ADD information. It can update the shop it
    // successfully read, and nothing else: it must not be able to declare the
    // shop missing or unreachable, because the shell renders both of those as
    // a full-screen takeover in place of the tabs. Without this, a successful
    // open/closed write followed by a flaky confirmation read would replace
    // the merchant's whole app — tab, scroll position and all — with an error
    // about something that had in fact just worked.
    // Startup is over the moment ANY read comes back, including one whose
    // data is about to be discarded. Every launch overlaps two reads — the
    // provider's mount effect and the dashboard's focus effect — so one is
    // always superseded; leaving `setLoading(false)` below the discard meant
    // a fast good read could be thrown away and the surviving slow one could
    // hang on flaky mobile data (supabase-js sets no client timeout), pinning
    // the merchant on a spinner with no retry while a complete copy of their
    // shop had already arrived and been dropped.
    setLoading(false);

    // The DATA of a superseded read is stale, though: a read issued before a
    // write commits can return after it, and the last setShop would win. So
    // the test is "has something NEWER already been applied", not "has
    // something newer been issued" — a read that comes back first still gets
    // to paint, and is only ever displaced by a later one that actually
    // lands.
    if (id <= appliedId.current) return;
    appliedId.current = id;

    if (silent) {
      if (data && !error) setShop(data as Shop);
      else if (error) console.error('[MerchantContext] silent refresh failed:', error.message);
      return;
    }

    if (error) {
      console.error('[MerchantContext] failed to load shop:', error.message);
      setLoadFailed(true);
      setNotFound(false);
    } else if (!data) {
      setLoadFailed(false);
      setNotFound(true);
    } else {
      setShop(data as Shop);
      setNotFound(false);
      setLoadFailed(false);
    }
  }, [shopId]);

  useEffect(() => {
    refreshShop();
  }, [refreshShop]);

  // Independent of whether the shop row itself loads: shopId is known the
  // moment this provider mounts (it is passed in, not fetched), and a shop
  // owner whose connection is flaky should still get registered for push.
  useEffect(() => {
    if (shopId) registerForPushNotifications('merchant', shopId);
  }, [shopId]);

  const setShopOpen = useCallback(
    async (open: boolean) => {
      const id = (openWriteId.current += 1);
      setShop((prev) => (prev ? { ...prev, is_open: open } : prev));
      const { error } = await supabase.from('shops').update({ is_open: open }).eq('id', shopId);

      // A superseded write's outcome says nothing about the current state.
      if (id !== openWriteId.current) return;

      if (error) {
        // Re-read rather than assuming the old value was !open. The switch is
        // on the dashboard twice and in settings, so two taps can overlap: if
        // the second write fails, flipping to !open would leave the UI showing
        // the opposite of what the first (successful) write actually stored.
        console.error('[MerchantContext] failed to update is_open:', error.message);
        await refreshShop({ silent: true });
        return;
      }

      // Verify even on success, once the last write has settled. Two taps in
      // a row are two independent requests: if they arrive out of order, both
      // succeed and the database keeps whichever landed last, which need not
      // be what the owner sees. This one extra read is worth it — the value
      // decides whether a whole town can order from this shop tonight.
      //
      // Silent, both here and on the failure path above: a confirmation read
      // that cannot itself be confirmed leaves the optimistic value on screen,
      // which is far better than tearing down the shell over it.
      await refreshShop({ silent: true });
    },
    [shopId, refreshShop]
  );

  return (
    <MerchantContext.Provider
      value={{ shopId, shop, loading, notFound, loadFailed, refreshShop, setShopOpen }}
    >
      {children}
    </MerchantContext.Provider>
  );
}

export function useMerchant() {
  const ctx = useContext(MerchantContext);
  if (!ctx) throw new Error('useMerchant must be used within MerchantProvider');
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Shared helpers used across merchant screens                         */
/* ------------------------------------------------------------------ */

// Grouping used by the orders tabs and the dashboard counters. Kept here
// so "what counts as active" is defined once rather than drifting between
// the badge on the dashboard and the list it links to.
export const NEW_STATUSES = ['placed'] as const;
export const ACTIVE_STATUSES = ['confirmed', 'preparing', 'ready_for_pickup', 'picked_up'] as const;
export const DONE_STATUSES = ['delivered', 'cancelled'] as const;

export const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

export const daysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

// What the shop actually keeps from an order: the goods, minus Kwiko's
// commission. The delivery fee is collected on the rider's behalf and was
// never the shop's money, so it is deliberately not part of this.
export const payoutOf = (order: { goods_total: number; commission_amount: number }) =>
  Number(order.goods_total ?? 0) - Number(order.commission_amount ?? 0);
