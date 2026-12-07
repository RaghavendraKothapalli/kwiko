import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ImageBackground, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/AuthContext';
import { useLanguage, TranslationKey } from '../lib/LanguageContext';
import { colors, radius, spacing, fonts } from '../lib/theme';
import { Icon } from './Icon';
import { tileForCategory } from './art';
import { OrderStatus } from '../lib/types';

// The strip that sits above the tab bar while an order is in flight, so the
// answer to "where is my stuff" is on screen no matter which tab you are on.
//
// This is the one piece of the app that earns its place by NOT being a
// screen. An order in progress is the single most anxious thing a customer is
// holding, and making them remember which tab it lives under — or worse,
// re-find it in history — is how a delivery app feels slow even when the
// delivery is fast. A live strip costs 60dp and removes the whole errand.
//
// It is deliberately not a notification. Notifications fire once, at an
// instant, and are gone; this is ambient and always current, and the two do
// different jobs. The push tells you something CHANGED. This tells you where
// things STAND.

export const LIVE_BAR_HEIGHT = 64;

/** Stages in the order they happen. The strip's progress track is just this
 *  list's index, which keeps it honest: there is no separate notion of
 *  "percent done" that could drift from the actual status. */
const FLOW: OrderStatus[] = ['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'picked_up'];

const STATUS_LABEL: Record<OrderStatus, TranslationKey> = {
  placed: 'statusPlaced',
  confirmed: 'statusConfirmed',
  preparing: 'statusPreparing',
  ready_for_pickup: 'statusReady',
  picked_up: 'statusPickedUp',
  delivered: 'statusDelivered',
  cancelled: 'statusCancelled',
};

export interface LiveOrder {
  id: string;
  status: OrderStatus;
  itemName: string;
  extraCount: number;
  category: string | null;
}

const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? rel[0] ?? null : rel ?? null;

/**
 * The customer's most recent order that has not finished yet, kept current.
 *
 * Lives as a hook rather than inside the strip because the tab navigator also
 * needs to know: when a strip is showing, every tab scene has to give up
 * LIVE_BAR_HEIGHT at the bottom or the strip covers the last row of whatever
 * is scrolled under it. Two consumers, one subscription.
 */
export function useLiveOrder(): LiveOrder | null {
  const { customerId } = useAuth();
  const [order, setOrder] = useState<LiveOrder | null>(null);

  const load = useCallback(async () => {
    if (!customerId) {
      setOrder(null);
      return;
    }
    const { data, error } = await supabase
      .from('orders')
      .select('id, status, order_items ( product_name_snapshot, products ( category ) )')
      .eq('customer_id', customerId)
      .not('status', 'in', '("delivered","cancelled")')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    // A strip that cannot load is simply not shown. It is a convenience on
    // top of the Orders tab, never the only way to reach an order, so
    // failing quiet is the right failure here.
    if (error || !data) {
      setOrder(null);
      return;
    }

    const items = ((data as any).order_items ?? []) as
      { product_name_snapshot: string; products: { category: string } | { category: string }[] | null }[];
    const first = items[0];

    setOrder({
      id: (data as any).id,
      status: (data as any).status as OrderStatus,
      itemName: first?.product_name_snapshot ?? '',
      extraCount: Math.max(0, items.length - 1),
      category: one(first?.products)?.category ?? null,
    });
  }, [customerId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!customerId) return;
    // Both events matter, and for different reasons: UPDATE is a status
    // moving on (and, at 'delivered', the strip earning its own dismissal),
    // INSERT is a brand new order that should raise the strip without the
    // customer having to leave and come back to a tab.
    const channel = supabase
      .channel(`live-order-${customerId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `customer_id=eq.${customerId}` },
        () => load()
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders', filter: `customer_id=eq.${customerId}` },
        () => load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [customerId, load]);

  return order;
}

export function LiveOrderBar({ order, onPress }: { order: LiveOrder; onPress: () => void }) {
  const { t } = useLanguage();

  const stage = FLOW.indexOf(order.status);
  // Never zero, even at the first stage. A progress track sitting at 0% reads
  // as "nothing is happening", which is the opposite of what a just-placed
  // order means — the shop has it, the clock is running.
  const progress = Math.max(0.12, (stage + 1) / FLOW.length);

  const subtitle = order.extraCount > 0
    ? `${order.itemName} +${order.extraCount}`
    : order.itemName;

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={s.bar}>
      <ImageBackground
        source={tileForCategory(order.category, order.id)}
        style={s.thumb}
        imageStyle={s.thumbImage}
      >
        {/* The category tiles carry illustrations now, and at 38px one
            reduces to a coloured smudge that a white glyph disappears into.
            The scrim keeps the bag readable while letting enough of the tile
            through to still tint the thumbnail by what was ordered. */}
        <View style={s.thumbScrim}>
          <Icon name="bag" size={18} color={colors.onDark} />
        </View>
      </ImageBackground>

      <View style={s.copy}>
        <Text style={s.title} numberOfLines={1}>{t(STATUS_LABEL[order.status])}</Text>
        {subtitle ? <Text style={s.sub} numberOfLines={1}>{subtitle}</Text> : null}
        <View style={s.track}>
          <View style={[s.fill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>

      <View style={s.view}>
        <Text style={s.viewText}>{t('liveView')}</Text>
      </View>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  bar: {
    height: LIVE_BAR_HEIGHT - 8,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.xl,
    borderWidth: 1, borderColor: colors.line,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    // Matches the tab bar's own lift so the two read as one floating stack
    // rather than as a card that happened to land near a bar.
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }, elevation: 14,
  },

  thumb: {
    width: 38, height: 38, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  thumbImage: { resizeMode: 'cover', borderRadius: radius.md },
  thumbScrim: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(8,11,9,0.45)', borderRadius: radius.md,
  },

  copy: { flex: 1, gap: 3 },
  title: { fontSize: 13, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.2 },
  sub: { fontSize: 10.5, fontFamily: fonts.semibold, color: colors.muted },

  track: {
    height: 3, borderRadius: 2, backgroundColor: colors.track,
    overflow: 'hidden', marginTop: 2,
  },
  fill: { height: 3, borderRadius: 2, backgroundColor: colors.green900 },

  view: {
    borderRadius: radius.pill, borderWidth: 1.2, borderColor: colors.green900,
    paddingHorizontal: spacing.md, paddingVertical: 7,
  },
  viewText: { fontSize: 11.5, fontFamily: fonts.extrabold, color: colors.green900, letterSpacing: 0.3 },
});

export default LiveOrderBar;
