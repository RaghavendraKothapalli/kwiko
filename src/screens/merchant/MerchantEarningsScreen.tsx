import React, { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, FlatList, RefreshControl, TouchableOpacity } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../lib/LanguageContext';
import { useMerchant, startOfToday, daysAgo, payoutOf } from '../../lib/MerchantContext';
import { colors, radius, spacing, type as typo, money, formatDate } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Card, DetailRow, Divider, EmptyState, LoadingView } from '../../components/ui';
import { MerchantHeader, ChipRow, StatTile } from '../../components/merchantUi';

type Period = 'today' | 'week' | 'month' | 'all';

interface EarningOrder {
  id: string;
  goods_total: number;
  commission_amount: number;
  commission_rate_snapshot: number;
  total_amount: number;
  created_at: string;
}

const SINCE: Record<Period, () => string | null> = {
  today: () => startOfToday(),
  week: () => daysAgo(6),   // today plus the previous six days
  month: () => daysAgo(29),
  all: () => null,
};

export default function MerchantEarningsScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { shopId, shop } = useMerchant();

  const [period, setPeriod] = useState<Period>('week');
  const [orders, setOrders] = useState<EarningOrder[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    // Only delivered orders count as earnings. Anything still moving can
    // still be cancelled, so counting it would show the owner money that
    // might never arrive.
    let query = supabase
      .from('orders')
      .select('id, goods_total, commission_amount, commission_rate_snapshot, total_amount, created_at')
      .eq('shop_id', shopId)
      .eq('status', 'delivered')
      .order('created_at', { ascending: false });

    const since = SINCE[period]();
    if (since) query = query.gte('created_at', since);

    const [earnRes, pendingRes] = await Promise.all([
      query,
      supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('shop_id', shopId)
        .in('status', ['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'picked_up']),
    ]);

    if (earnRes.error) {
      console.error('[Earnings] load failed:', earnRes.error.message);
      return;
    }
    setOrders((earnRes.data ?? []) as EarningOrder[]);
    setPendingCount(pendingRes.count ?? 0);
  }, [shopId, period]);

  // Only the very first fetch blocks the screen. Switching period refetches
  // in place, so the chips stay put and the numbers update under them
  // instead of the whole screen flashing to a spinner on every tap.
  // useFocusEffect, not useEffect: the merchant tabs stay mounted, so with a
  // plain mount effect the sequence "open Earnings → go to Orders → mark one
  // delivered → come back" left the net figure, the delivered count and the
  // list all showing the state from before the delivery. Dashboard, Orders
  // and Catalogue all refetch on focus for exactly this reason.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        await load();
        setLoading(false);
      })();
    }, [load])
  );

  const totals = useMemo(() => {
    const gross = orders.reduce((sum, o) => sum + Number(o.goods_total ?? 0), 0);
    const commission = orders.reduce((sum, o) => sum + Number(o.commission_amount ?? 0), 0);
    return {
      gross,
      commission,
      net: gross - commission,
      count: orders.length,
      avg: orders.length ? gross / orders.length : 0,
      rate: orders.length ? Number(orders[0].commission_rate_snapshot ?? 0) : Number(shop?.commission_rate ?? 0),
    };
  }, [orders, shop]);

  if (loading) return <LoadingView />;

  return (
    <FlatList
      style={s.container}
      data={orders}
      keyExtractor={(o) => o.id}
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
      ListHeaderComponent={
        <>
          <MerchantHeader eyebrow={t('mEarningsTitle')} title={shop?.name ?? ''}>
            <View style={s.heroBox}>
              <Text style={s.heroLabel}>{t('mNetEarnings')}</Text>
              <Text style={s.heroValue}>{money(totals.net)}</Text>
              <Text style={s.heroMeta}>
                {totals.count} {t('mDelivered')}
              </Text>
            </View>
          </MerchantHeader>

          <View style={s.chipWrap}>
            <ChipRow<Period>
              value={period}
              onChange={setPeriod}
              options={[
                { key: 'today', label: t('mPeriodToday') },
                { key: 'week', label: t('mPeriodWeek') },
                { key: 'month', label: t('mPeriodMonth') },
                { key: 'all', label: t('mPeriodAll') },
              ]}
            />
          </View>

          <View style={s.statRow}>
            <StatTile icon="checkCircle" value={String(totals.count)} label={t('mDelivered')} />
            <StatTile icon="chart" value={money(totals.avg)} label={t('mAvgOrder')} />
            <StatTile icon="tag" value={`${totals.rate}%`} label={t('mCommission')} tone="warn" />
          </View>

          {/* A period total says how much; the calendar says which days. An
              owner looking at one usually wants the other next. */}
          <TouchableOpacity
            style={s.calendarLink}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('MerchantCalendar')}
          >
            <View style={s.calendarIcon}>
              <Icon name="calendar" size={19} color={colors.green900} />
            </View>
            <View style={s.calendarText}>
              <Text style={s.calendarTitle}>{t('mViewCalendar')}</Text>
              <Text style={s.calendarSub}>{t('mViewCalendarSub')}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </TouchableOpacity>

          <Text style={s.sectionTitle}>{t('mBreakdown')}</Text>
          <Card style={s.breakdownCard}>
            <DetailRow label={t('mGrossSales')} value={money(totals.gross)} />
            <DetailRow
              label={`${t('mCommission')} (${totals.rate}%)`}
              value={`− ${money(totals.commission)}`}
              valueStyle={s.negative}
            />
            <Divider />
            <DetailRow label={t('mNetToYou')} value={money(totals.net)} strong />

            <View style={s.noteBox}>
              <Icon name="info" size={17} color={colors.muted} />
              <Text style={s.noteText}>
                {t('mPayoutNote')}
                {pendingCount > 0 ? ` ${t('mPendingNote')}` : ''}
              </Text>
            </View>
          </Card>

          {orders.length > 0 ? (
            <Text style={s.sectionTitle}>{t('mOrderWise')}</Text>
          ) : null}
        </>
      }
      ListEmptyComponent={
        <EmptyState icon="rupee" title={t('mNoEarnings')} subtitle={t('mNoEarningsSub')} />
      }
      renderItem={({ item }) => (
        <Card style={s.orderCard}>
          <View style={s.orderIcon}>
            <Icon name="checkCircle" size={20} color={colors.green900} />
          </View>
          <View style={s.orderInfo}>
            <Text style={s.orderId}>#{item.id.slice(0, 8).toUpperCase()}</Text>
            <Text style={s.orderDate}>{formatDate(item.created_at)}</Text>
          </View>
          <View style={s.orderMoney}>
            <Text style={s.orderPayout}>{money(payoutOf(item))}</Text>
            <Text style={s.orderGross}>
              {money(item.goods_total)} − {money(item.commission_amount)}
            </Text>
          </View>
        </Card>
      )}
    />
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  list: { paddingBottom: spacing.xxxl, gap: spacing.md },

  heroBox: { marginTop: spacing.xl },
  heroLabel: { ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Regular', color: colors.yellow },
  heroValue: { fontSize: 34, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 4 },
  heroMeta: { fontSize: 12, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 2 },

  chipWrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  statRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.lg },

  calendarLink: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg, marginTop: spacing.lg,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line,
    padding: spacing.lg, minHeight: 44,
  },
  calendarIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  calendarText: { flex: 1 },
  calendarTitle: { ...typo.bodyStrong, color: colors.ink },
  calendarSub: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: 2 },

  sectionTitle: {
    ...typo.h3, color: colors.ink,
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  breakdownCard: { marginHorizontal: spacing.lg },
  negative: { color: colors.danger },
  noteBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    padding: spacing.md, marginTop: spacing.md,
  },
  noteText: { flex: 1, fontSize: 11.5, color: colors.muted, lineHeight: 16, fontFamily: 'Figtree-Medium' },

  orderCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg,
  },
  orderIcon: {
    width: 38, height: 38, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  orderInfo: { flex: 1 },
  orderId: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.ink, letterSpacing: 0.3 },
  orderDate: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  orderMoney: { alignItems: 'flex-end' },
  orderPayout: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  orderGross: { fontSize: 10.5, fontFamily: 'Figtree-SemiBold', color: colors.faint, marginTop: 2 },
});
