import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Linking, RefreshControl,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { setOrderStatus, NEXT_STATUS } from '../../lib/orderActions';
import { directionsUrl } from '../../lib/location';
import { colors, radius, spacing, type as typo, shadow, money, formatDate } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Card, DarkStatusBar, DetailRow, Divider, EmptyState, LoadingView, Pill } from '../../components/ui';
import { OrderStatus } from '../../lib/types';

interface DetailOrder {
  id: string;
  status: OrderStatus;
  goods_total: number;
  delivery_fee: number;
  commission_amount: number;
  commission_rate_snapshot: number;
  total_amount: number;
  /** The customer's gratuity. Never part of total_amount and never
   *  commissionable (see 005_tracking.sql) — but it IS cash the merchant or
   *  the partner physically collects, so the "customer pays" line adds it. */
  tip_amount: number;
  created_at: string;
  notes: string | null;
  // Snapshotted onto the order at checkout, for the same reason the product
  // names are: the customer can edit the address row afterwards, and an
  // in-flight order must not silently change where it is going.
  delivery_lat: number | null;
  delivery_lng: number | null;
  customers: { full_name: string | null; phone: string } | null;
  addresses: {
    full_address: string;
    landmark: string | null;
    lat: number | null;
    lng: number | null;
  } | null;
}

interface DetailItem {
  id: string;
  product_name_snapshot: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

const STATUS_LABEL: Record<OrderStatus, TranslationKey> = {
  placed: 'statusPlaced',
  confirmed: 'statusConfirmed',
  preparing: 'statusPreparing',
  ready_for_pickup: 'statusReady',
  picked_up: 'statusPickedUp',
  delivered: 'statusDelivered',
  cancelled: 'statusCancelled',
};

const ACTION_LABEL: Partial<Record<OrderStatus, TranslationKey>> = {
  placed: 'acceptOrder',
  confirmed: 'startPreparing',
  preparing: 'markReady',
  ready_for_pickup: 'mMarkPickedUp',
  picked_up: 'mMarkDelivered',
};

const toneFor = (status: OrderStatus): 'success' | 'danger' | 'warn' | 'neutral' => {
  if (status === 'delivered') return 'success';
  if (status === 'cancelled') return 'danger';
  if (status === 'placed') return 'warn';
  return 'neutral';
};

// PostgREST returns a to-one relation as an object, but some versions and
// some query shapes hand back a single-element array. Normalising here
// keeps that difference out of the render code.
function one<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default function MerchantOrderDetailScreen({ route, navigation }: any) {
  const { orderId } = route.params;
  const { t } = useLanguage();

  const [order, setOrder] = useState<DetailOrder | null>(null);
  const [items, setItems] = useState<DetailItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The order genuinely is not there. Permanent; retrying cannot help. */
  const [missing, setMissing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const retryingRef = useRef(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('mOrderDetail') });
  }, [navigation, t]);

  // A status write plus its reload takes two round trips, and a merchant who
  // hits back in between leaves this screen mid-flight.
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async () => {
    const [orderRes, itemRes] = await Promise.all([
      supabase
        .from('orders')
        .select('id, status, goods_total, delivery_fee, commission_amount, commission_rate_snapshot, total_amount, tip_amount, created_at, notes, delivery_lat, delivery_lng, customers(full_name, phone), addresses(full_address, landmark, lat, lng)')
        .eq('id', orderId)
        .maybeSingle(),
      supabase
        .from('order_items')
        .select('id, product_name_snapshot, quantity, unit_price, line_total')
        .eq('order_id', orderId),
    ]);

    // Deliberately NOT cleared on a failed refresh: an order already on screen
    // is better company than a blank page while the connection sorts itself
    // out.
    //
    // The error and the empty result are kept apart. maybeSingle() answers a
    // row that genuinely is not there with { data: null, error: null }, and
    // rendering that as "couldn't load — Retry" gives a merchant a button that
    // can never work: they tap it, get the same screen, tap again, forever,
    // with nothing ever saying the order is gone.
    if (orderRes.error) {
      console.error('[OrderDetail] load failed:', orderRes.error.message);
      setMissing(false);
    } else if (orderRes.data) {
      const raw = orderRes.data as any;
      setMissing(false);
      setOrder({
        ...raw,
        customers: one(raw.customers),
        addresses: one(raw.addresses),
      } as DetailOrder);
    } else {
      setMissing(true);
    }
    if (itemRes.error) console.error('[OrderDetail] items failed:', itemRes.error.message);
    else if (itemRes.data) setItems(itemRes.data as DetailItem[]);
  }, [orderId]);

  useEffect(() => {
    (async () => {
      await load();
      setLoading(false);
    })();
  }, [load]);

  const advance = async (next: OrderStatus) => {
    setBusy(true);
    const error = await setOrderStatus(orderId, next);
    if (!alive.current) return;
    if (error) Alert.alert(t('orderFailed'), error);
    await load();
    if (!alive.current) return;
    setBusy(false);
  };

  const reject = () => {
    Alert.alert(t('mRejectConfirm'), t('mRejectConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('rejectOrder'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          const error = await setOrderStatus(orderId, 'cancelled');
          if (!alive.current) return;
          if (error) Alert.alert(t('orderFailed'), error);
          await load();
          if (!alive.current) return;
          setBusy(false);
        },
      },
    ]);
  };

  if (loading) return <LoadingView />;

  if (!order) {
    return (
      <View style={s.flex}>
        <DarkStatusBar />
        {missing ? (
          <EmptyState
            icon="info"
            title={t('mOrderGone')}
            subtitle={t('mOrderGoneSub')}
            actionLabel={t('backToHome')}
            onAction={() => navigation.goBack()}
            style={s.failedState}
          />
        ) : (
          <EmptyState
            icon="alert"
            title={t('loadFailed')}
            subtitle={t('loadFailedSub')}
            actionLabel={retrying ? t('loading') : t('retry')}
            // Guarded against a double tap and against the merchant leaving
            // mid-request — this was the one async path in the file without
            // either.
            // Guarded by a ref, not by the `retrying` state: EmptyState's
            // button has no disabled prop, so a same-frame double tap would
            // otherwise fire two overlapping loads.
            onAction={async () => {
              if (retryingRef.current) return;
              retryingRef.current = true;
              setRetrying(true);
              await load();
              retryingRef.current = false;
              if (!alive.current) return;
              setRetrying(false);
            }}
            style={s.failedState}
          />
        )}
      </View>
    );
  }

  const payout = Number(order.goods_total ?? 0) - Number(order.commission_amount ?? 0);
  const next = NEXT_STATUS[order.status];
  const actionKey = ACTION_LABEL[order.status];
  const customerPhone = order.customers?.phone ?? '';

  // The order's own snapshot wins; the live address row is the fallback for
  // orders placed before the pin existed. Both halves must be present — a lat
  // with no lng is not half a location, it is a broken one.
  const pinLat = order.delivery_lat ?? order.addresses?.lat ?? null;
  const pinLng = order.delivery_lng ?? order.addresses?.lng ?? null;
  const hasPin = pinLat != null && pinLng != null;

  // Wrapped for the same reason Navigate is: a shop running Kwiko on a
  // Wi-Fi-only counter tablet has no dialer to handle `tel:`, openURL rejects,
  // and an uncaught rejection is a red box in development and a dead button
  // in production — the merchant taps it three times and decides the app is
  // broken.
  const callCustomer = async () => {
    if (!customerPhone) return;
    try {
      await Linking.openURL(`tel:${customerPhone}`);
    } catch (e) {
      console.error('[OrderDetail] dialer open failed:', e);
      Alert.alert(t('mCall'), customerPhone);
    }
  };

  const openDirections = async () => {
    if (!hasPin) return;
    const url = directionsUrl(pinLat as number, pinLng as number);
    try {
      await Linking.openURL(url);
    } catch (e) {
      // A handset with no browser and no Maps is rare but real, and an
      // unhandled rejection here would take the screen down with it.
      console.error('[OrderDetail] maps open failed:', e);
      Alert.alert(t('mapsFailed'), url);
    }
  };

  return (
    <View style={s.flex}>
      <DarkStatusBar />
      <ScrollView
        style={s.container}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.green900}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {/* -------- Status -------- */}
        <Card style={s.heroCard}>
          <View style={s.heroTop}>
            <View>
              <Text style={s.heroId}>#{order.id.slice(0, 8).toUpperCase()}</Text>
              <Text style={s.heroDate}>{formatDate(order.created_at)}</Text>
            </View>
            <Pill label={t(STATUS_LABEL[order.status])} tone={toneFor(order.status)} />
          </View>
          <Divider />
          <View style={s.heroPayout}>
            <View>
              <Text style={s.heroPayoutLabel}>{t('mYourPayout')}</Text>
              <Text style={s.heroPayoutValue}>{money(payout)}</Text>
            </View>
            <View style={s.heroPayoutIcon}>
              <Icon name="rupee" size={24} color={colors.green900} />
            </View>
          </View>
        </Card>

        {/* -------- Customer -------- */}
        <Text style={s.sectionTitle}>{t('mCustomer')}</Text>
        <Card style={s.rowCard}>
          <View style={s.rowIcon}>
            <Icon name="user" size={21} color={colors.green900} />
          </View>
          <View style={s.rowText}>
            <Text style={s.rowTitle}>{order.customers?.full_name || t('mNoName')}</Text>
            <Text style={s.rowSub}>{customerPhone || '—'}</Text>
          </View>
          {customerPhone ? (
            <TouchableOpacity style={s.callBtn} onPress={callCustomer}>
              <Icon name="phone" size={17} color={colors.onDark} />
              <Text style={s.callText}>{t('mCall')}</Text>
            </TouchableOpacity>
          ) : null}
        </Card>

        {/* -------- Address -------- */}
        {/* The whole point of asking the customer for a GPS pin is this
            button. Half the lanes in Kovvur have no name on any map, so a
            typed address gets a rider to the area and a pin gets them to the
            door — which is the difference between one delivery and a phone
            call from the end of the street. */}
        <Text style={s.sectionTitle}>{t('mDeliverTo')}</Text>
        <Card style={s.addressCard}>
          <View style={s.rowCard}>
            <View style={s.rowIcon}>
              <Icon name={hasPin ? 'locate' : 'pin'} size={21} color={colors.green900} />
            </View>
            <View style={s.rowText}>
              <Text style={s.addressLine}>{order.addresses?.full_address ?? '—'}</Text>
              {order.addresses?.landmark ? (
                <Text style={s.rowSub}>{order.addresses.landmark}</Text>
              ) : null}
            </View>
          </View>

          {hasPin ? (
            <TouchableOpacity activeOpacity={0.85} style={s.navBtn} onPress={openDirections}>
              <Icon name="navigate" size={19} color={colors.onAccent} />
              <Text style={s.navText}>{t('mNavigate')}</Text>
            </TouchableOpacity>
          ) : (
            <View style={s.noPinRow}>
              <Icon name="info" size={16} color={colors.muted} />
              <Text style={s.noPinText}>{t('mNoPin')}</Text>
            </View>
          )}
        </Card>

        {/* -------- Items -------- */}
        <Text style={s.sectionTitle}>{t('mItems')}</Text>
        <Card>
          {items.map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <Divider style={s.itemDivider} /> : null}
              <View style={s.itemRow}>
                <View style={s.qtyChip}>
                  <Text style={s.qtyText}>{item.quantity}</Text>
                </View>
                <View style={s.itemInfo}>
                  <Text style={s.itemName} numberOfLines={2}>{item.product_name_snapshot}</Text>
                  <Text style={s.itemUnit}>{money(item.unit_price)} each</Text>
                </View>
                <Text style={s.itemTotal}>{money(item.line_total)}</Text>
              </View>
            </View>
          ))}
        </Card>

        {/* -------- Money -------- */}
        <Text style={s.sectionTitle}>{t('mBreakdown')}</Text>
        <Card>
          <DetailRow label={t('mGoodsTotal')} value={money(order.goods_total)} />
          <DetailRow
            label={`${t('mCommission')} (${Number(order.commission_rate_snapshot ?? 0)}%)`}
            value={`− ${money(order.commission_amount)}`}
            valueStyle={s.negative}
          />
          <Divider />
          <DetailRow label={t('mYourPayout')} value={money(payout)} strong />
          <Divider />
          <DetailRow label={t('mDeliveryFeeNote')} value={money(order.delivery_fee)} labelStyle={s.muted} valueStyle={s.muted} />
          {/* total_amount ALONE was wrong here. A customer who adds a tip is
              told to hand over total + tip in cash on delivery, and the person
              actually taking that cash was being shown the figure without it —
              ₹520 on this screen against ₹540 in the customer's hand. The tip
              is not the shop's money, so it gets its own line rather than
              being folded silently into the total. */}
          {Number(order.tip_amount ?? 0) > 0 ? (
            <DetailRow label={t('mTipLine')} value={money(Number(order.tip_amount))} labelStyle={s.muted} valueStyle={s.muted} />
          ) : null}
          <DetailRow
            label={t('mCustomerPays')}
            value={money(Number(order.total_amount) + Number(order.tip_amount ?? 0))}
            labelStyle={s.muted}
            valueStyle={s.muted}
          />

          <View style={s.noteBox}>
            <Icon name="info" size={17} color={colors.muted} />
            <Text style={s.noteText}>{t('mPayoutNote')}</Text>
          </View>
        </Card>
      </ScrollView>

      {/* -------- Actions -------- */}
      {next && actionKey ? (
        <View style={s.bar}>
          {order.status === 'placed' ? (
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={busy}
              style={[s.barBtn, s.rejectBtn, busy && s.busy]}
              onPress={reject}
            >
              <Text style={s.rejectText}>{t('rejectOrder')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={busy}
            style={[s.barBtn, s.advanceBtn, busy && s.busy]}
            onPress={() => advance(next)}
          >
            <Icon name="check" size={19} color={colors.onDark} />
            <Text style={s.advanceText}>{t(actionKey)}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  failedState: { flex: 1, justifyContent: 'center' },
  container: { flex: 1 },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl },

  heroCard: { gap: spacing.sm },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  heroId: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.ink, letterSpacing: 0.3 },
  heroDate: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  heroPayout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroPayoutLabel: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-SemiBold' },
  heroPayoutValue: { fontSize: 26, fontFamily: 'Figtree-ExtraBold', color: colors.green900, marginTop: 2 },
  heroPayoutIcon: {
    width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },

  sectionTitle: { ...typo.h3, color: colors.ink, marginTop: spacing.xl, marginBottom: spacing.md },

  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  addressCard: { gap: spacing.md },
  navBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: colors.yellow, borderRadius: radius.md,
    paddingVertical: 13,
  },
  navText: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
  noPinRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  noPinText: { flex: 1, fontSize: 11, fontFamily: 'Figtree-SemiBold', color: colors.muted, lineHeight: 15 },
  rowIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.ink },
  rowSub: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  addressLine: { fontSize: 13.5, fontFamily: 'Figtree-SemiBold', color: colors.ink, lineHeight: 19 },
  callBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.greenFill, borderWidth: 1, borderColor: colors.green900, borderRadius: radius.pill,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  callText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },

  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  itemDivider: { marginVertical: spacing.md },
  qtyChip: {
    minWidth: 28, height: 28, borderRadius: radius.sm, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
  },
  qtyText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.ink, lineHeight: 19 },
  itemUnit: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  itemTotal: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },

  negative: { color: colors.danger },
  muted: { color: colors.muted, fontSize: 13, fontFamily: 'Figtree-Regular' },
  noteBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    padding: spacing.md, marginTop: spacing.md,
  },
  noteText: { flex: 1, fontSize: 11.5, color: colors.muted, lineHeight: 16, fontFamily: 'Figtree-Medium' },

  bar: {
    flexDirection: 'row', gap: spacing.sm,
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line,
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 26, ...shadow.bar,
  },
  barBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingVertical: 14, borderRadius: radius.md,
  },
  advanceBtn: { backgroundColor: colors.greenFill, flex: 1.4, borderWidth: 1, borderColor: colors.green900 },
  advanceText: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  rejectBtn: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.danger },
  rejectText: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.danger },
  busy: { opacity: 0.5 },
});
