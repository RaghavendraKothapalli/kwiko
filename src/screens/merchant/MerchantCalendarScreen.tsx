import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useMerchant, payoutOf } from '../../lib/MerchantContext';
import { colors, radius, spacing, type as typo, money, slopTo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import {
  Card, LoadingView, EmptyState, Divider, DetailRow, ScreenHeader,
} from '../../components/ui';

// The trading month at a glance.
//
// The earnings screen answers "how much did I make", by period. It cannot
// answer the question a shop owner actually asks at the end of a month,
// which is "which days were good". That is a shape question, and a list of
// numbers is the wrong instrument for it — a grid is the right one. Two
// minutes on this screen tells an owner that Sundays are dead and that the
// 12th was their best day all month, and both of those are decisions:
// when to stock up, when to close early, when to run an offer.
//
// Deliberately NOT a chart library. A month is 30 boxes; a dependency to
// draw 30 boxes is a dependency to maintain forever.

const WEEKDAY_KEYS: TranslationKey[] = [
  'wdSun', 'wdMon', 'wdTue', 'wdWed', 'wdThu', 'wdFri', 'wdSat',
];

const MONTH_KEYS: TranslationKey[] = [
  'monJan', 'monFeb', 'monMar', 'monApr', 'monMay', 'monJun',
  'monJul', 'monAug', 'monSep', 'monOct', 'monNov', 'monDec',
];

// Four steps of the brand green laid over the card. Alphas rather than four
// hand-picked hexes so the ramp stays honest if the brand green ever moves,
// and capped at 0.50 so the day number keeps its contrast on the busiest day.
const HEAT = [
  'transparent',
  'rgba(53,192,119,0.13)',
  'rgba(53,192,119,0.26)',
  'rgba(53,192,119,0.50)',
];

interface DayOrder {
  id: string;
  status: string;
  goods_total: number;
  commission_amount: number;
  total_amount: number;
  created_at: string;
}

interface DayBucket {
  orders: DayOrder[];
  sales: number;
  payout: number;
  count: number;
}

const emptyBucket = (): DayBucket => ({ orders: [], sales: 0, payout: 0, count: 0 });

const monthStart = (year: number, month: number) => new Date(year, month, 1, 0, 0, 0, 0);

interface TodayParts { y: number; m: number; d: number }

const todayParts = (): TodayParts => {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() };
};

export default function MerchantCalendarScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { shopId } = useMerchant();

  // Held as three numbers, not as a Date. A shop phone sits on the counter
  // for days, so "today" has to be refreshed — but a fresh Date object on
  // every focus is a new identity, and this value is a dependency of the
  // effect that picks the selected day. That combination silently cleared the
  // owner's selection every time they came back from an order. Returning the
  // SAME object when the date has not changed is what makes the refresh free.
  const [today, setToday] = useState(() => todayParts());
  const [cursor, setCursor] = useState(() => monthStart(today.y, today.m));
  const [rows, setRows] = useState<DayOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const load = useCallback(async () => {
    setLoading(true);
    const from = monthStart(year, month);
    const to = monthStart(year, month + 1); // JS rolls December into next Jan

    const { data, error } = await supabase
      .from('orders')
      .select('id, status, goods_total, commission_amount, total_amount, created_at')
      .eq('shop_id', shopId)
      .gte('created_at', from.toISOString())
      .lt('created_at', to.toISOString())
      .order('created_at', { ascending: true })
      .limit(500);

    if (error) {
      console.error('[Calendar] load failed:', error.message);
      setRows([]);
    } else {
      setRows((data ?? []) as DayOrder[]);
    }
    setLoading(false);
  }, [shopId, year, month]);

  // Focus only — a plain useEffect alongside this would fire on mount too and
  // send the same 500-row month query twice on every cold open and every
  // arrow tap.
  useFocusEffect(
    useCallback(() => {
      setToday((prev) => {
        const next = todayParts();
        // Same object back when the date has not turned over, so this costs
        // no render and does not disturb the selected day.
        return prev.y === next.y && prev.m === next.m && prev.d === next.d ? prev : next;
      });
      load();
    }, [load])
  );

  // Land on today when the visible month contains it, so the screen opens on
  // something rather than on an empty detail panel.
  useEffect(() => {
    setSelected(year === today.y && month === today.m ? today.d : null);
  }, [year, month, today]);

  const { buckets, best, monthTotals } = useMemo(() => {
    const map = new Map<number, DayBucket>();
    let salesTotal = 0;
    let payoutTotal = 0;
    let countTotal = 0;

    for (const row of rows) {
      const day = new Date(row.created_at).getDate();
      const bucket = map.get(day) ?? emptyBucket();
      bucket.orders.push(row);

      // A cancelled order is not trade. It stays in the day's list — an owner
      // wants to see it — but it never counts toward the day's money or its
      // heat, or a day of cancellations would look like a good day.
      if (row.status !== 'cancelled') {
        bucket.count += 1;
        bucket.sales += Number(row.goods_total ?? 0);
        countTotal += 1;
        salesTotal += Number(row.goods_total ?? 0);
      }
      if (row.status === 'delivered') {
        const p = payoutOf(row);
        bucket.payout += p;
        payoutTotal += p;
      }
      map.set(day, bucket);
    }

    let max = 0;
    map.forEach((b) => { max = Math.max(max, b.sales); });

    return {
      buckets: map,
      best: max,
      monthTotals: { sales: salesTotal, payout: payoutTotal, count: countTotal },
    };
  }, [rows]);

  const grid = useMemo(() => {
    const first = monthStart(year, month).getDay();          // 0 = Sunday
    const days = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < first; i += 1) cells.push(null);
    for (let d = 1; d <= days; d += 1) cells.push(d);
    // Pad to a whole number of weeks so the last row does not stretch its
    // cells across the full width.
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [year, month]);

  const heatFor = (day: number) => {
    const bucket = buckets.get(day);
    if (!bucket || bucket.sales <= 0 || best <= 0) return 0;
    const ratio = bucket.sales / best;
    if (ratio > 0.66) return 3;
    if (ratio > 0.33) return 2;
    return 1;
  };

  const isToday = (day: number) => year === today.y && month === today.m && day === today.d;

  const step = (delta: number) => {
    setCursor(monthStart(year, month + delta));
  };

  // Never let an owner page into a month that cannot have data yet — the
  // forward arrow simply stops at the current month.
  const canGoForward = year < today.y || (year === today.y && month < today.m);

  const detail = selected != null ? buckets.get(selected) : undefined;
  // Stated separately rather than folded into the count: the rows below are
  // ALL the day's orders, and a header that says "3" over five lines reads as
  // a bug rather than as a distinction.
  const cancelledCount = detail
    ? detail.orders.filter((o) => o.status === 'cancelled').length
    : 0;

  return (
    <View style={s.container}>
      {/* ScreenHeader, not MerchantHeader: this screen is PUSHED over the
          merchant tab bar, so the tabs are gone and MerchantHeader has no
          back control — the only way out was the hardware button. Settings
          is a pushed merchant screen too and uses this same header. */}
      <ScreenHeader
        subtitle={t('mCalendarEyebrow')}
        title={t('mCalendarTitle')}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* ---- month switcher ---- */}
        <View style={s.monthRow}>
          <TouchableOpacity style={s.monthBtn} onPress={() => step(-1)} hitSlop={slopTo(40)}>
            <Icon name="chevronLeft" size={19} color={colors.ink} />
          </TouchableOpacity>

          <View style={s.monthText}>
            <Text style={s.monthName}>{t(MONTH_KEYS[month])} {year}</Text>
            <Text style={s.monthSub}>
              {monthTotals.count} {monthTotals.count === 1 ? t('mOrderWord') : t('mOrdersWord')}
              {'  ·  '}
              {money(monthTotals.sales)}
            </Text>
          </View>

          <TouchableOpacity
            style={[s.monthBtn, !canGoForward && s.monthBtnOff]}
            onPress={() => canGoForward && step(1)}
            disabled={!canGoForward}
            hitSlop={slopTo(40)}
          >
            <Icon
              name="chevronRight"
              size={19}
              color={canGoForward ? colors.ink : colors.disabledFg}
            />
          </TouchableOpacity>
        </View>

        {/* ---- grid ---- */}
        <Card style={s.gridCard}>
          <View style={s.weekRow}>
            {WEEKDAY_KEYS.map((key) => (
              <Text key={key} style={s.weekLabel}>{t(key)}</Text>
            ))}
          </View>

          {loading ? (
            <View style={s.gridLoading}>
              <LoadingView />
            </View>
          ) : (
            <View style={s.grid}>
              {grid.map((day, i) => {
                if (day == null) return <View key={`pad-${i}`} style={s.cell} />;
                const level = heatFor(day);
                const on = selected === day;
                return (
                  <TouchableOpacity
                    key={day}
                    style={s.cell}
                    onPress={() => setSelected(on ? null : day)}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        s.cellInner,
                        { backgroundColor: HEAT[level] },
                        isToday(day) && s.cellToday,
                        on && s.cellSelected,
                      ]}
                    >
                      <Text style={[s.cellDay, level === 0 && s.cellDayQuiet]}>{day}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={s.legend}>
            <Text style={s.legendText}>{t('mHeatLow')}</Text>
            {HEAT.map((bg, i) => (
              <View
                key={i}
                style={[s.legendSwatch, { backgroundColor: bg }, i === 0 && s.legendSwatchEmpty]}
              />
            ))}
            <Text style={s.legendText}>{t('mHeatHigh')}</Text>
          </View>
        </Card>

        {/* ---- selected day ---- */}
        {selected != null ? (
          <Card style={s.dayCard}>
            <View style={s.dayHead}>
              <View style={s.dayIcon}>
                <Icon name="calendar" size={19} color={colors.green900} />
              </View>
              <View style={s.dayHeadText}>
                <Text style={s.dayTitle}>
                  {selected} {t(MONTH_KEYS[month])} {year}
                </Text>
                <Text style={s.daySub}>
                  {(detail?.count ?? 0)}{' '}
                  {(detail?.count ?? 0) === 1 ? t('mOrderWord') : t('mOrdersWord')}
                  {cancelledCount > 0 ? `  ·  ${cancelledCount} ${t('mCancelledWord')}` : ''}
                </Text>
              </View>
            </View>

            <Divider style={s.dayDivider} />

            <DetailRow label={t('mSalesLabel')} value={money(detail?.sales ?? 0)} />
            <DetailRow label={t('mPayoutLabel')} value={money(detail?.payout ?? 0)} strong />

            {detail && detail.orders.length > 0 ? (
              <View style={s.orderList}>
                {detail.orders.map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    style={s.orderRow}
                    activeOpacity={0.8}
                    onPress={() =>
                      navigation.navigate('MerchantOrderDetail', { orderId: o.id })
                    }
                  >
                    <Text style={s.orderTime}>
                      {new Date(o.created_at).toLocaleTimeString([], {
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </Text>
                    <View style={s.orderMid}>
                      <Text
                        style={[s.orderStatus, o.status === 'cancelled' && s.orderStatusOff]}
                        numberOfLines={1}
                      >
                        #{o.id.slice(0, 6).toUpperCase()}
                      </Text>
                      {o.status === 'cancelled' ? (
                        <Icon name="xCircle" size={15} color={colors.danger} />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        s.orderAmount,
                        // Struck as well as labelled: the amount column is the
                        // one an owner adds up in their head, and an unmarked
                        // ₹420 in it is money they did not make.
                        o.status === 'cancelled' && s.orderAmountOff,
                      ]}
                    >
                      {money(o.goods_total)}
                    </Text>
                    <Icon name="chevronRight" size={15} color={colors.muted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={s.dayEmpty}>{t('mNoOrdersDay')}</Text>
            )}
          </Card>
        ) : null}

        {!loading && rows.length === 0 ? (
          <EmptyState
            icon="calendar"
            title={t('mNoMonthData')}
            subtitle={t('mNoMonthDataSub')}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg },

  monthRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  monthBtn: {
    width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  monthBtnOff: { backgroundColor: colors.disabledBg, borderColor: colors.disabledFg },
  monthText: { flex: 1, alignItems: 'center' },
  monthName: { fontSize: 17, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  monthSub: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-SemiBold', marginTop: 3 },

  gridCard: { paddingHorizontal: spacing.md },
  weekRow: { flexDirection: 'row', marginBottom: spacing.sm },
  weekLabel: {
    flex: 1, textAlign: 'center',
    ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.muted,
  },
  gridLoading: { height: 220, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Exactly a seventh of the row, so five or six week-rows always line up
  // under the weekday header regardless of how the month falls.
  cell: { width: `${100 / 7}%`, padding: 3 },
  cellInner: {
    aspectRatio: 1, borderRadius: radius.sm,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'transparent',
  },
  // `goldLine` lands at 2.97:1 on a card — a hair under the 3:1 a UI marker
  // needs, and this one has a job: it is how an owner finds today in a grid
  // of thirty identical boxes. yellowDeep is the same gold, one step down.
  cellToday: { borderColor: colors.yellowDeep },
  cellSelected: { borderColor: colors.green900, borderWidth: 2 },
  cellDay: { fontSize: 12.5, fontFamily: 'Figtree-Bold', color: colors.ink },
  // A day with no trade should recede rather than compete with the days that
  // had some — that difference is the whole reason the grid exists.
  cellDayQuiet: { color: colors.faint, fontFamily: 'Figtree-SemiBold' },

  legend: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, marginTop: spacing.lg,
  },
  legendSwatch: { width: 15, height: 15, borderRadius: 4 },
  legendSwatchEmpty: { borderWidth: 1, borderColor: colors.line },
  legendText: { ...typo.tiny, fontSize: 9, fontFamily: 'Figtree-Regular', color: colors.muted, marginHorizontal: 4 },

  dayCard: {},
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dayIcon: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  dayHeadText: { flex: 1 },
  dayTitle: { ...typo.h3, color: colors.ink },
  daySub: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: 2 },
  dayDivider: { marginVertical: spacing.md },
  dayEmpty: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: spacing.md },

  orderList: { marginTop: spacing.md, gap: 2 },
  orderRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    minHeight: 44, paddingVertical: 6,
  },
  orderTime: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-SemiBold', width: 62 },
  orderMid: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  orderStatus: { flexShrink: 1, ...typo.small, color: colors.body, fontFamily: 'Figtree-Bold' },
  orderStatusOff: { color: colors.faint, textDecorationLine: 'line-through' },
  orderAmount: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  orderAmountOff: { color: colors.faint, textDecorationLine: 'line-through', fontFamily: 'Figtree-Bold' },
});
