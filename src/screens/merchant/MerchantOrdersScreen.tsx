import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useMerchant, ACTIVE_STATUSES, DONE_STATUSES } from '../../lib/MerchantContext';
import { setOrderStatus, NEXT_STATUS } from '../../lib/orderActions';
import { colors, radius, spacing, type as typo, money } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Card, EmptyState, LoadingView, Pill } from '../../components/ui';
import { MerchantHeader, Segmented } from '../../components/merchantUi';
import { MerchantOrder, OrderStatus } from '../../lib/types';

type Bucket = 'new' | 'active' | 'done';

const STATUS_LABEL: Record<OrderStatus, TranslationKey> = {
  placed: 'statusPlaced',
  confirmed: 'statusConfirmed',
  preparing: 'statusPreparing',
  ready_for_pickup: 'statusReady',
  picked_up: 'statusPickedUp',
  delivered: 'statusDelivered',
  cancelled: 'statusCancelled',
};

// The button that moves an order one step forward. Pickup and delivery are
// on the shop for now because there is no rider app yet — when riders ship,
// those two move to the rider and drop out of this map.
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

export default function MerchantOrdersScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { shopId, shop } = useMerchant();

  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [bucket, setBucket] = useState<Bucket>('new');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  // "We could not check" is a different fact from "there is nothing", and
  // on this screen confusing the two tells a shop with a queue of orders
  // that it has none. Same flag ShopListScreen and MerchantCatalogue keep.
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    // One query for every bucket, filtered client-side. A single shop's
    // order volume is small enough that this is far cheaper than three
    // round trips, and it makes the tab counts free.
    const { data, error } = await supabase
      .from('orders')
      .select('id, status, goods_total, delivery_fee, commission_amount, commission_rate_snapshot, total_amount, created_at, order_items(quantity, product_name_snapshot)')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false })
      .limit(120);

    if (error) {
      // Returning here used to leave `orders` at [] and the list rendered the
      // "no new orders" empty state — so a shop with a queue waiting, on one
      // blink of 4G, was told it had nothing to cook. "We could not check" and
      // "there is nothing" are opposite facts and must not share a screen.
      console.error('[MerchantOrders] load failed:', error.message);
      setFailed(true);
      return;
    }
    setFailed(false);
    setOrders((data ?? []) as MerchantOrder[]);
  }, [shopId]);

  // Accepting or rejecting an order happens on MerchantOrderDetail, which is
  // pushed on the ROOT stack — this list stays mounted underneath and only
  // heard about the change through realtime. Refetching on focus means coming
  // back always shows the truth, even before `orders` is added to the
  // supabase_realtime publication.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        await load();
        setLoading(false);
      })();
    }, [load])
  );

  useEffect(() => {
    const channel = supabase
      .channel(`merchant-orders-${shopId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `shop_id=eq.${shopId}` },
        () => { load(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [shopId, load]);

  const buckets = useMemo(() => ({
    new: orders.filter((o) => o.status === 'placed'),
    active: orders.filter((o) => (ACTIVE_STATUSES as readonly string[]).includes(o.status)),
    done: orders.filter((o) => (DONE_STATUSES as readonly string[]).includes(o.status)),
  }), [orders]);

  const visible = buckets[bucket];

  const advance = async (orderId: string, next: OrderStatus) => {
    setBusyId(orderId);
    const error = await setOrderStatus(orderId, next);
    if (error) Alert.alert(t('orderFailed'), error);
    await load();
    setBusyId(null);
  };

  const reject = (orderId: string) => {
    Alert.alert(t('mRejectConfirm'), t('mRejectConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('rejectOrder'),
        style: 'destructive',
        onPress: async () => {
          setBusyId(orderId);
          const error = await setOrderStatus(orderId, 'cancelled');
          if (error) Alert.alert(t('orderFailed'), error);
          await load();
          setBusyId(null);
        },
      },
    ]);
  };

  const timeAgo = (iso: string) => {
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return t('justNow');
    if (mins < 60) return `${mins} ${t('minutesAgo')}`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} ${t('hoursAgo')}`;
    return `${Math.floor(hours / 24)}d`;
  };

  const emptyFor = (b: Bucket) => {
    if (b === 'new') return { title: t('mNoNewOrders'), sub: t('mNoNewOrdersSub') };
    if (b === 'active') return { title: t('noActiveOrders'), sub: t('mNoActiveSub') };
    return { title: t('mNoDone'), sub: t('mNoDoneSub') };
  };

  if (loading) return <LoadingView />;

  const empty = emptyFor(bucket);

  return (
    <View style={s.container}>
      <MerchantHeader eyebrow={t('mOrdersTitle')} title={shop?.name ?? ''} compact />

      <View style={s.segmentWrap}>
        <Segmented<Bucket>
          value={bucket}
          onChange={setBucket}
          options={[
            { key: 'new', label: t('mFilterNew'), count: buckets.new.length },
            { key: 'active', label: t('mFilterActive'), count: buckets.active.length },
            { key: 'done', label: t('mFilterDone') },
          ]}
        />
      </View>

      <FlatList
        data={visible}
        keyExtractor={(order) => order.id}
        contentContainerStyle={s.list}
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
        ListEmptyComponent={
          failed ? (
            <EmptyState
              icon="alert"
              title={t('loadFailed')}
              subtitle={t('mOrdersLoadFailedSub')}
              actionLabel={t('retry')}
              onAction={load}
            />
          ) : (
            <EmptyState icon="navOrders" title={empty.title} subtitle={empty.sub} />
          )
        }
        renderItem={({ item }) => {
          const items = item.order_items ?? [];
          const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
          const preview = items.map((i) => i.product_name_snapshot).slice(0, 2).join(', ');
          const next = NEXT_STATUS[item.status];
          const actionKey = ACTION_LABEL[item.status];
          const busy = busyId === item.id;

          return (
            <Card style={s.card}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={s.cardTop}
                onPress={() => navigation.navigate('MerchantOrderDetail', { orderId: item.id })}
              >
                <View style={s.headRow}>
                  <Text style={s.orderId}>#{item.id.slice(0, 8).toUpperCase()}</Text>
                  <Pill label={t(STATUS_LABEL[item.status])} tone={toneFor(item.status)} />
                </View>

                <Text style={s.preview} numberOfLines={1}>
                  {itemCount} {itemCount === 1 ? t('itemWord') : t('itemsWord')}
                  {preview ? ` · ${preview}` : ''}
                  {items.length > 2 ? ` +${items.length - 2}` : ''}
                </Text>

                <View style={s.metaRow}>
                  <View style={s.metaLeft}>
                    <Icon name="clock" size={16} color={colors.faint} />
                    <Text style={s.metaText}>{timeAgo(item.created_at)}</Text>
                  </View>
                  <Text style={s.total}>{money(item.total_amount)}</Text>
                </View>
              </TouchableOpacity>

              {next && actionKey ? (
                <View style={s.actions}>
                  {item.status === 'placed' ? (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={busy}
                      style={[s.btn, s.rejectBtn, busy && s.busy]}
                      onPress={() => reject(item.id)}
                    >
                      <Text style={s.rejectText}>{t('rejectOrder')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={busy}
                    style={[s.btn, s.advanceBtn, busy && s.busy]}
                    onPress={() => advance(item.id, next)}
                  >
                    <Text style={s.advanceText}>{t(actionKey)}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </Card>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  segmentWrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },

  card: { gap: spacing.md },
  cardTop: { gap: 7 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  orderId: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink, letterSpacing: 0.3 },
  preview: { ...typo.small, color: colors.body, fontFamily: 'Figtree-Medium', lineHeight: 17 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  metaLeft: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.faint },
  total: { fontSize: 16, fontFamily: 'Figtree-ExtraBold', color: colors.ink },

  actions: { flexDirection: 'row', gap: spacing.sm },
  btn: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 12, borderRadius: radius.md,
  },
  advanceBtn: { backgroundColor: colors.greenFill, borderWidth: 1, borderColor: colors.green900 },
  advanceText: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  rejectBtn: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.danger },
  rejectText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.danger },
  busy: { opacity: 0.5 },
});
