import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, StatusBar, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useDelivery } from '../../lib/DeliveryContext';
import { useLanguage } from '../../lib/LanguageContext';
import {
  colors, radius, spacing, fonts, icon as iconSize, layout,
  money, formatDateTime, type as typo,
} from '../../lib/theme';
import { Card, EmptyState, LoadingView } from '../../components/ui';
import { Icon } from '../../components/Icon';

// What the partner has earned, and what they are holding.
//
// Two numbers matter here and they are NOT the same number, which is the
// whole reason this screen is laid out the way it is:
//
//   Earned   delivery pay plus tips. This is the partner's money.
//   Collected  the cash in their bag. This belongs to the shops until it is
//              handed over, and a partner who confuses the two ends the week
//              short. Hence the note at the bottom, and hence "earned" being
//              the big green number while "collected" is stated plainly and
//              in a neutral colour.

interface Trip {
  id: string;
  delivered_at: string | null;
  created_at: string;
  delivery_payout: number;
  delivery_fee: number;
  tip_amount: number;
  total_amount: number;
  shops: { name: string } | { name: string }[] | null;
}

const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? (rel[0] ?? null) : (rel ?? null);

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const startOfWeek = () => {
  const d = startOfToday();
  // Monday as the first day: a delivery week in a market town runs with the
  // shops, and the shops reset on Monday.
  const weekday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - weekday);
  return d;
};

export default function DeliveryEarningsScreen() {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { riderId } = useDelivery();

  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!riderId) {
      setTrips([]);
      setLoading(false);
      return;
    }
    setFailed(false);
    const { data, error } = await supabase
      .from('orders')
      .select('id, delivered_at, created_at, delivery_payout, delivery_fee, tip_amount, total_amount, shops ( name )')
      .eq('rider_id', riderId)
      .eq('status', 'delivered')
      .order('delivered_at', { ascending: false })
      .limit(60);

    if (error) {
      console.error('[delivery] earnings load failed:', error.message);
      setFailed(true);
    } else {
      setTrips((data ?? []) as Trip[]);
    }
    setLoading(false);
  }, [riderId]);

  // Refreshed on every return to the tab rather than once on mount: a
  // partner checks this straight after finishing a delivery, and a figure
  // that is one job out of date is the one thing that makes somebody stop
  // trusting the screen.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const dayStart = startOfToday().getTime();
  const weekStart = startOfWeek().getTime();

  const when = (trip: Trip) => new Date(trip.delivered_at ?? trip.created_at).getTime();
  const earnedOn = (trip: Trip) => (trip.delivery_payout || trip.delivery_fee) + trip.tip_amount;

  const today = trips.filter((trip) => when(trip) >= dayStart);
  const week = trips.filter((trip) => when(trip) >= weekStart);

  const sum = (rows: Trip[], f: (t: Trip) => number) => rows.reduce((n, r) => n + f(r), 0);

  const todayEarned = sum(today, earnedOn);
  const weekEarned = sum(week, earnedOn);
  const weekPay = sum(week, (r) => r.delivery_payout || r.delivery_fee);
  const weekTips = sum(week, (r) => r.tip_amount);

  return (
    <View style={s.flex}>
      <StatusBar barStyle="light-content" />
      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <Text style={s.eyebrow}>{t('dTabEarnings')}</Text>
        <Text style={s.headerValue}>{money(todayEarned)}</Text>
        <Text style={s.headerSub}>
          {t('dEarningsToday')} · {today.length} {t('dEarningsTrips')}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[s.body, { paddingBottom: layout.tabBarSpace + spacing.lg }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green900} />
        }
      >
        {loading ? (
          <LoadingView />
        ) : failed ? (
          <EmptyState icon="alert" title={t('loadFailed')} actionLabel={t('retry')} onAction={load} />
        ) : (
          <>
            <Card style={s.summary}>
              <Text style={s.summaryTitle}>{t('dEarningsWeek')}</Text>
              <View style={s.summaryRow}>
                <SummaryCell label={t('dEarningsPayout')} value={money(weekPay)} />
                <View style={s.cellDivider} />
                <SummaryCell label={t('dEarningsTips')} value={money(weekTips)} tone="gold" />
                <View style={s.cellDivider} />
                <SummaryCell label={t('dEarningsTrips')} value={String(week.length)} />
              </View>
              <View style={s.totalRow}>
                <Text style={s.totalLabel}>{t('dEarningsTotal')}</Text>
                <Text style={s.totalValue}>{money(weekEarned)}</Text>
              </View>
            </Card>

            {trips.length === 0 ? (
              <EmptyState icon="bike" title={t('dEarningsEmpty')} subtitle={t('dEarningsEmptySub')} />
            ) : (
              <View style={s.list}>
                {trips.map((trip) => {
                  const shop = one(trip.shops);
                  return (
                    <View key={trip.id} style={s.tripRow}>
                      <View style={s.tripIcon}>
                        <Icon name="checkCircle" size={iconSize.sm} color={colors.savings} />
                      </View>
                      <View style={s.tripBody}>
                        <Text style={s.tripShop} numberOfLines={1}>{shop?.name ?? '—'}</Text>
                        <Text style={s.tripWhen}>
                          {formatDateTime(trip.delivered_at ?? trip.created_at)}
                        </Text>
                      </View>
                      <View style={s.tripMoney}>
                        <Text style={s.tripEarn}>{money(earnedOn(trip))}</Text>
                        {trip.tip_amount > 0 ? (
                          <Text style={s.tripTip}>
                            +{money(trip.tip_amount)} {t('dEarningsTips')}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <View style={s.cashNote}>
              <Icon name="info" size={iconSize.xs} color={colors.muted} />
              <Text style={s.cashNoteText}>{t('dCashNote')}</Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function SummaryCell({
  label, value, tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'gold';
}) {
  return (
    <View style={s.cell}>
      <Text style={[s.cellValue, tone === 'gold' && s.cellValueGold]}>{value}</Text>
      <Text style={s.cellLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },

  header: {
    backgroundColor: colors.headerBg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.goldLine,
  },
  eyebrow: { ...typo.tiny, color: colors.onDarkMuted },
  headerValue: { ...typo.display, color: colors.onDark, marginTop: spacing.sm },
  headerSub: { ...typo.small, color: colors.onDarkMuted, marginTop: 2 },

  body: { padding: spacing.lg, gap: spacing.lg },

  summary: { gap: spacing.lg },
  summaryTitle: { ...typo.h3, color: colors.ink },
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, alignItems: 'center', gap: 3 },
  cellDivider: { width: 1, height: 30, backgroundColor: colors.line },
  cellValue: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.ink },
  cellValueGold: { color: colors.goldSoft },
  cellLabel: { ...typo.tiny, color: colors.faint, textAlign: 'center' },

  totalRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.md,
  },
  totalLabel: { ...typo.bodyStrong, color: colors.body },
  totalValue: { ...typo.h2, color: colors.savings },

  list: { gap: spacing.sm },
  tripRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.line, padding: spacing.md,
  },
  tripIcon: {
    width: 34, height: 34, borderRadius: radius.sm,
    backgroundColor: colors.green100, alignItems: 'center', justifyContent: 'center',
  },
  tripBody: { flex: 1, gap: 2 },
  tripShop: { ...typo.bodyStrong, color: colors.ink },
  tripWhen: { ...typo.tiny, color: colors.faint },
  tripMoney: { alignItems: 'flex-end', gap: 2 },
  tripEarn: { ...typo.bodyStrong, color: colors.savings },
  tripTip: { fontSize: 10.5, fontFamily: fonts.semibold, color: colors.goldSoft },

  cashNote: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md,
  },
  cashNoteText: { flex: 1, ...typo.small, color: colors.muted, lineHeight: 18 },
});
