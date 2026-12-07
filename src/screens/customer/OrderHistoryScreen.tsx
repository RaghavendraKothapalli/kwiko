import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { colors, radius, spacing, type as typo, shadow, money, formatDateTime, layout } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { EmptyState, Pill, SkeletonList } from '../../components/ui';
import { Order, OrderStatus } from '../../lib/types';

const STATUS_LABEL: Record<OrderStatus, TranslationKey> = {
  placed: 'statusPlaced',
  confirmed: 'statusConfirmed',
  preparing: 'statusPreparing',
  ready_for_pickup: 'statusReady',
  picked_up: 'statusPickedUp',
  delivered: 'statusDelivered',
  cancelled: 'statusCancelled',
};

const toneFor = (status: OrderStatus): 'success' | 'danger' | 'warn' => {
  if (status === 'delivered') return 'success';
  if (status === 'cancelled') return 'danger';
  return 'warn';
};

// PostgREST hands back a to-one relation as either an object or a
// single-element array depending on how it infers the join. Normalise once.
const one = <T,>(rel: T | T[] | null | undefined): T | null => {
  if (!rel) return null;
  return Array.isArray(rel) ? rel[0] ?? null : rel;
};

export default function OrderHistoryScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { customerId } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!customerId) {
      setOrders([]);
      return;
    }
    // shops(name) so each row says where the order came from, and reviews(id)
    // so a delivered order knows whether it has been rated — one query rather
    // than one extra round trip per order.
    const { data, error } = await supabase
      .from('orders')
      .select('id, shop_id, status, total_amount, created_at, shops(name), reviews(id)')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false });

    if (error) console.error('[OrderHistory] load failed:', error.message);
    else if (data) setOrders(data as unknown as Order[]);
  }, [customerId]);

  // Focus only, not focus + mount: both would fire on a cold open and send
  // this (relation-embedding, so not cheap) query twice. Refetching on focus
  // also means an order placed or rated elsewhere is current when you return.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        await load();
        setLoading(false);
      })();
    }, [load])
  );

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.eyebrow}>{t('accountEyebrow')}</Text>
        <Text style={s.headerTitle}>{t('titleOrders')}</Text>
      </View>

      {loading ? (
        <SkeletonList rows={4} style={s.loadingPad} />
      ) : (
      <FlatList
        contentContainerStyle={s.content}
        data={orders}
        keyExtractor={(order) => order.id}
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
          <EmptyState
            icon="navOrders"
            title={t('noOrders')}
            subtitle={t('noOrdersSub')}
            actionLabel={t('browseShops')}
            onAction={() => navigation.navigate('ShopList', { category: 'grocery' })}
          />
        }
        renderItem={({ item }) => {
          const shop = one(item.shops);
          const isRated = (item.reviews?.length ?? 0) > 0;
          const canRate = item.status === 'delivered' && !isRated;

          return (
            <View style={s.card}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={s.cardMain}
                onPress={() => navigation.navigate('OrderTracking', { orderId: item.id })}
              >
                <View style={s.iconWrap}>
                  <Icon name="bag" size={23} color={colors.green900} />
                </View>

                <View style={s.info}>
                  <Text style={s.shopName} numberOfLines={1}>
                    {shop?.name ?? `#${item.id.slice(0, 8).toUpperCase()}`}
                  </Text>
                  <Text style={s.date}>{formatDateTime(item.created_at)}</Text>
                  <View style={s.pillRow}>
                    <Pill label={t(STATUS_LABEL[item.status])} tone={toneFor(item.status)} />
                    {isRated ? <Pill label={t('rated')} tone="neutral" /> : null}
                  </View>
                </View>

                <View style={s.right}>
                  <Text style={s.total}>{money(item.total_amount)}</Text>
                  <Icon name="chevronRight" size={18} color={colors.faint} />
                </View>
              </TouchableOpacity>

              {canRate ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={s.rateRow}
                  onPress={() =>
                    navigation.navigate('RateOrder', {
                      orderId: item.id,
                      shopId: item.shop_id,
                      shopName: shop?.name ?? '',
                    })
                  }
                >
                  <Icon name="star" size={17} color={colors.star} />
                  <Text style={s.rateText}>{t('rateAction')}</Text>
                  <Icon name="chevronRight" size={16} color={colors.faint} />
                </TouchableOpacity>
              ) : null}
            </View>
          );
        }}
      />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    backgroundColor: colors.headerBg,
    // The gold lining, same edge and weight as every other header band.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  eyebrow: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted },
  headerTitle: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },

  content: {
    padding: spacing.lg, gap: spacing.md, flexGrow: 1,
    paddingBottom: layout.tabBarSpace,
  },
  loadingPad: { paddingBottom: layout.tabBarSpace },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line, ...shadow.card,
  },
  cardMain: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg,
  },
  iconWrap: {
    width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  info: { flex: 1 },
  shopName: { fontSize: 14.5, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  date: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  pillRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  right: { alignItems: 'flex-end', gap: spacing.sm },
  total: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.ink },

  rateRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    borderTopWidth: 1, borderTopColor: colors.line,
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
  },
  rateText: { flex: 1, fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
});
