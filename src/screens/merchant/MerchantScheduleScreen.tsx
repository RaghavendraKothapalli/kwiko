import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, SectionList, RefreshControl, TouchableOpacity, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useMerchant } from '../../lib/MerchantContext';
import { colors, radius, spacing, type as typo, money, icon, slopTo } from '../../lib/theme';
import {
  SLOTS, DAY_NAMES, MONTHS, HORIZON_DAYS, DEFAULT_SLOT_CAPACITY,
  startOfDay, sameDay, slotForHour, slotRangeLabel,
} from '../../lib/slots';
import { Icon } from '../../components/Icon';
import { Card, EmptyState, LoadingView, ScreenHeader } from '../../components/ui';

// What the provider is doing next.
//
// This screen did not exist, and its absence was the largest hole in the
// services vertical. The customer could pick a window, the order stored it,
// the tracking screen showed it back — and the person who actually has to
// turn up at the house had no screen anywhere in the app that told them
// where to be. MerchantCalendar looks like it would answer this and does
// not: it is a heat map of past REVENUE, which is a different question asked
// by a different person on a different day.
//
// Shaped as a diary rather than a list. A service provider's day is a set of
// windows with jobs in them, and the two facts they need before leaving the
// house are how many stops there are and in what order — both of which a
// flat list of orders sorted by time makes you count for yourself.
//
// The address and the phone number are the payload. Everything else on a row
// is context; those two are what gets somebody to a door, so both are one tap
// from doing their job rather than buried behind a detail screen.

interface Booking {
  id: string;
  status: string;
  total_amount: number;
  scheduled_for: string;
  notes: string | null;
  customers: { full_name: string | null; phone: string | null } | { full_name: string | null; phone: string | null }[] | null;
  addresses: { full_address: string; landmark: string | null } | { full_address: string; landmark: string | null }[] | null;
  order_items: { quantity: number; product_name_snapshot: string }[] | null;
}

/** PostgREST hands a to-one relation back as an object OR a one-element
 *  array depending on the query shape, so every read goes through this. */
const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? rel[0] ?? null : rel ?? null;

/** Bookings that no longer need anybody to travel. Cancelled is obvious;
 *  delivered means the job is done and the provider does not want yesterday's
 *  finished work sitting at the top of today's list. */
const DONE = ['delivered', 'cancelled'];

interface SlotSection {
  title: string;
  /** Kept so the header can say "2 of 4 taken" rather than just a count. */
  taken: number;
  capacity: number;
  data: Booking[];
}

export default function MerchantScheduleScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { shopId, shop } = useMerchant();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dayOffset, setDayOffset] = useState(0);

  const capacity = Number(shop?.slot_capacity ?? DEFAULT_SLOT_CAPACITY) || DEFAULT_SLOT_CAPACITY;

  const load = useCallback(async () => {
    if (!shopId) return;
    // The whole horizon in one query rather than one per day: seven days of a
    // small-town provider's diary is a few dozen rows, and re-querying on
    // every tap of the day strip would put a spinner between the owner and a
    // question they are scanning back and forth to answer.
    const from = startOfDay(new Date());
    const to = new Date(from);
    to.setDate(from.getDate() + HORIZON_DAYS);

    const { data, error } = await supabase
      .from('orders')
      .select(
        'id, status, total_amount, scheduled_for, notes, ' +
        'customers(full_name, phone), addresses(full_address, landmark), ' +
        'order_items(quantity, product_name_snapshot)'
      )
      .eq('shop_id', shopId)
      .not('scheduled_for', 'is', null)
      .gte('scheduled_for', from.toISOString())
      .lt('scheduled_for', to.toISOString())
      .order('scheduled_for', { ascending: true });

    if (error) {
      // Same rule as the orders list: "we could not check" and "you have
      // nothing on" are opposite facts, and telling a provider the second
      // when the first is true is how somebody stays home on a working day.
      console.error('[MerchantSchedule] load failed:', error.message);
      setFailed(true);
      return;
    }
    setFailed(false);
    setBookings((data ?? []) as unknown as Booking[]);
  }, [shopId]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await load();
        setLoading(false);
      })();
    }, [load])
  );

  const days = useMemo(() => {
    const base = startOfDay(new Date());
    return Array.from({ length: HORIZON_DAYS }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d;
    });
  }, []);

  /** How many live jobs sit on each day, for the badge on the day strip. */
  const perDayCount = useMemo(() => {
    const counts = new Array(HORIZON_DAYS).fill(0);
    const base = startOfDay(new Date());
    for (const b of bookings) {
      if (DONE.includes(b.status)) continue;
      const when = new Date(b.scheduled_for);
      const idx = Math.round((startOfDay(when).getTime() - base.getTime()) / 86_400_000);
      if (idx >= 0 && idx < HORIZON_DAYS) counts[idx] += 1;
    }
    return counts;
  }, [bookings]);

  const activeDay = days[dayOffset] ?? days[0];

  // One section per WINDOW, and empty windows are kept rather than filtered
  // out. A diary that only lists the hours you are busy cannot answer "what
  // have I got free on Thursday", which is the other half of why a provider
  // opens this screen.
  const sections = useMemo<SlotSection[]>(() => {
    const onDay = bookings.filter((b) => sameDay(new Date(b.scheduled_for), activeDay));
    return SLOTS.map((slot) => {
      const inSlot = onDay.filter(
        (b) => new Date(b.scheduled_for).getHours() === slot.startHour
      );
      return {
        title: `${t(slot.labelKey)} · ${slotRangeLabel(slot)}`,
        taken: inSlot.filter((b) => !DONE.includes(b.status)).length,
        capacity,
        data: inSlot,
      };
    });
  }, [bookings, activeDay, capacity, t]);

  const dayTitle = (d: Date) => {
    const today = startOfDay(new Date());
    const diff = Math.round((startOfDay(d).getTime() - today.getTime()) / 86_400_000);
    if (diff === 0) return t('slotToday');
    if (diff === 1) return t('slotTomorrow');
    return `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };

  if (loading) return <LoadingView />;

  return (
    <View style={s.container}>
      <ScreenHeader
        title={t('mScheduleTitle')}
        subtitle={shop?.name ?? undefined}
        onBack={() => navigation.goBack()}
      />

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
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
          <View style={s.strip}>
            {days.map((d, i) => {
              const on = i === dayOffset;
              const n = perDayCount[i];
              return (
                <TouchableOpacity
                  key={d.toISOString()}
                  activeOpacity={0.8}
                  style={[s.dayChip, on && s.dayChipOn]}
                  onPress={() => setDayOffset(i)}
                >
                  <Text style={[s.dayName, on && s.dayTextOn]} numberOfLines={1}>
                    {i === 0 ? t('slotToday') : DAY_NAMES[d.getDay()]}
                  </Text>
                  <Text style={[s.dayNum, on && s.dayTextOn]}>{d.getDate()}</Text>
                  {/* A dot, not a number, on the unselected days: the strip
                      is a "where is the work" scan, and seven two-digit
                      counts is a table, not a glance. */}
                  {n > 0 ? (
                    <View style={[s.dot, on && s.dotOn]}>
                      {on ? <Text style={s.dotText}>{n}</Text> : null}
                    </View>
                  ) : (
                    <View style={s.dotGap} />
                  )}
                </TouchableOpacity>
              );
            })}

            {/* The chip highlight alone is a weak answer to "which day am I
                looking at" once you have scrolled past the strip, and it is
                the question every row underneath depends on. */}
            <Text style={s.stripDay}>{dayTitle(activeDay)}</Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={s.slotHead}>
            <Text style={s.slotTitle}>{section.title}</Text>
            <Text
              style={[
                s.slotCount,
                section.taken >= section.capacity && s.slotCountFull,
              ]}
            >
              {section.taken >= section.capacity
                ? t('slotFull')
                : `${section.taken}/${section.capacity}`}
            </Text>
          </View>
        )}
        renderSectionFooter={({ section }) =>
          section.data.length === 0 ? (
            <Text style={s.slotEmpty}>{t('mScheduleSlotFree')}</Text>
          ) : null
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
          ) : null
        }
        renderItem={({ item }) => {
          const customer = one(item.customers);
          const address = one(item.addresses);
          const items = item.order_items ?? [];
          const done = DONE.includes(item.status);
          const when = new Date(item.scheduled_for);
          const slot = slotForHour(when.getHours());

          return (
            <Card style={[s.job, done && s.jobDone]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('MerchantOrderDetail', { orderId: item.id })}
              >
                <View style={s.jobTop}>
                  <View style={s.jobText}>
                    <Text style={s.jobName} numberOfLines={2}>
                      {items.map((i) => i.product_name_snapshot).join(', ') || t('mScheduleJob')}
                    </Text>
                    <Text style={s.jobWhen}>
                      {slot ? slotRangeLabel(slot) : ''} · {money(item.total_amount)}
                    </Text>
                  </View>
                  {done ? (
                    <View style={s.doneChip}>
                      <Text style={s.doneText}>
                        {item.status === 'cancelled' ? t('mCancelled') : t('mDelivered')}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {address ? (
                  <View style={s.jobRow}>
                    <Icon name="pin" size={icon.xs} color={colors.muted} />
                    <Text style={s.jobMeta} numberOfLines={2}>
                      {address.full_address}
                      {address.landmark ? ` · ${address.landmark}` : ''}
                    </Text>
                  </View>
                ) : null}

                {item.notes ? (
                  <View style={s.jobRow}>
                    <Icon name="info" size={icon.xs} color={colors.muted} />
                    <Text style={s.jobMeta} numberOfLines={2}>{item.notes}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>

              {/* The one action worth putting on the row itself. A provider
                  running late does not want to open an order to find a phone
                  number — that is three taps to say "I am ten minutes away". */}
              {customer?.phone && !done ? (
                <TouchableOpacity
                  style={s.callBtn}
                  onPress={() => Linking.openURL(`tel:${customer.phone}`)}
                  hitSlop={slopTo(44)}
                >
                  <Icon name="phone" size={icon.sm} color={colors.green900} />
                  <Text style={s.callText} numberOfLines={1}>
                    {customer.full_name?.trim() || t('mScheduleCustomer')}
                  </Text>
                </TouchableOpacity>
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

  list: { paddingBottom: spacing.xxxl },

  strip: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm,
    flexWrap: 'wrap',
  },
  dayChip: {
    flexGrow: 1, minWidth: 42, alignItems: 'center', gap: 2,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt, paddingVertical: spacing.sm,
  },
  dayChipOn: { backgroundColor: colors.green900, borderColor: colors.green900 },
  dayName: { fontSize: 11, fontFamily: 'Figtree-Bold', color: colors.muted },
  dayNum: { fontSize: 16, fontFamily: 'Figtree-ExtraBold', color: colors.ink, letterSpacing: -0.3 },
  dayTextOn: { color: colors.onAccent },
  dot: {
    width: 16, height: 16, borderRadius: 8, marginTop: 2,
    backgroundColor: colors.green900, alignItems: 'center', justifyContent: 'center',
  },
  dotOn: { backgroundColor: colors.onAccent },
  dotText: { fontSize: 10, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  dotGap: { height: 18, marginTop: 2 },
  stripDay: {
    ...typo.bodyStrong, color: colors.body,
    width: '100%', marginTop: spacing.sm,
  },

  slotHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm,
  },
  slotTitle: { ...typo.h3, color: colors.ink, flex: 1 },
  slotCount: { ...typo.small, fontFamily: 'Figtree-ExtraBold', color: colors.muted },
  slotCountFull: { color: colors.warn },
  slotEmpty: {
    ...typo.small, fontFamily: 'Figtree-Medium', color: colors.faint,
    marginHorizontal: spacing.lg, marginTop: 2,
  },

  job: { marginHorizontal: spacing.lg, marginTop: spacing.sm, gap: spacing.sm },
  // Kept on the list rather than hidden, because "this one is done" is part
  // of reading the day — but visibly settled, so the eye skips it.
  jobDone: { opacity: 0.6 },
  jobTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  jobText: { flex: 1 },
  jobName: { ...typo.bodyStrong, color: colors.ink, lineHeight: 19 },
  jobWhen: { ...typo.small, fontFamily: 'Figtree-SemiBold', color: colors.muted, marginTop: 2 },
  doneChip: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.sm,
    paddingHorizontal: spacing.sm, paddingVertical: 3,
  },
  doneText: { fontSize: 10.5, fontFamily: 'Figtree-ExtraBold', color: colors.faint },

  jobRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  jobMeta: { ...typo.small, fontFamily: 'Figtree-Medium', color: colors.muted, flex: 1, lineHeight: 17 },

  callBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    alignSelf: 'flex-start', marginTop: 2,
    backgroundColor: colors.green100, borderRadius: radius.pill,
    paddingHorizontal: spacing.md, paddingVertical: 7,
  },
  callText: { ...typo.small, fontFamily: 'Figtree-Bold', color: colors.green900, maxWidth: 200 },
});
