import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useLanguage } from '../lib/LanguageContext';
import { colors, radius, spacing, fonts, type as typo } from '../lib/theme';
import {
  SLOTS, Slot, DAY_NAMES, HORIZON_DAYS, DEFAULT_SLOT_CAPACITY,
  startOfDay, sameDay, slotState, slotRangeLabel, to12,
  fetchSlotLoad, fetchSlotCapacity, describeSlot,
} from '../lib/slots';

// When a service should happen.
//
// This is the one control that makes a housekeeping vertical different from a
// grocery one. Everything else about a service — the card, the cart, the
// order, the push notifications, the tracking stepper — is already the same
// machine. But "arriving in 20 minutes" is the wrong promise for a house
// cleaning, and the right one for onions. A person has to be home.
//
// Three rules do the work, and all three exist because a booking a customer
// cannot actually keep is worse than no booking at all:
//
//   LEAD_HOURS   A slot starting in the next two hours is not offered. The
//                provider has to get a person to your door, and "book me for
//                8am" at 7:55am is a promise somebody has to break.
//
//   past slots   Today's morning slot disappears once it is afternoon. The
//                first build of a picker like this always shows all four
//                slots every day and lets you book yesterday's breakfast.
//
//   capacity     NEW. A window closes once the provider already has as many
//                jobs in it as they said they can run. This screen drew a
//                "Full" chip from the first version and had no way on earth
//                to reach it: availability was decided entirely by the clock,
//                so one cleaner could be booked by every household in town
//                for the same Tuesday morning and would find out on Tuesday.
//                The number comes from the shop — see 009_slots.sql for why
//                it cannot be one constant for the whole town.
//
// The slot definitions themselves live in lib/slots.ts, because the merchant's
// schedule screen describes the same four windows to the other side of the
// same appointment and the two must never drift apart.

export { describeSlot };

export function ServiceSlotPicker({
  shopId,
  value,
  onChange,
}: {
  /** Whose diary is being filled. Capacity and existing bookings are both
   *  properties of the provider, so without this the picker can only reason
   *  about the clock — which is what it used to do. */
  shopId: string | null;
  value: Date | null;
  onChange: (when: Date) => void;
}) {
  const { t } = useLanguage();

  // Recomputed once per mount rather than on a timer. A checkout screen is
  // open for a minute or two; re-deriving this every second to retire a slot
  // mid-tap would be a worse bug than the one it prevents — and placeOrder
  // now genuinely does re-check before writing, which it did not when this
  // comment was first written.
  const now = useMemo(() => new Date(), []);

  const [load, setLoad] = useState<Record<string, number>>({});
  const [capacity, setCapacity] = useState(DEFAULT_SLOT_CAPACITY);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    const [cap, tally] = await Promise.all([
      fetchSlotCapacity(shopId),
      fetchSlotLoad({ shopId, from: now }),
    ]);
    setCapacity(cap);
    setLoad(tally);
    setLoading(false);
  }, [shopId, now]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const days = useMemo(() => {
    const base = startOfDay(now);
    return Array.from({ length: HORIZON_DAYS }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d;
    });
  }, [now]);

  const stateOf = useCallback(
    (day: Date, slot: Slot) => slotState({ day, slot, now, load, capacity }),
    [now, load, capacity]
  );

  const selectedDay = value ? startOfDay(value) : null;
  const dayHasRoom = useCallback(
    (day: Date) => SLOTS.some((sl) => stateOf(day, sl) === 'open'),
    [stateOf]
  );

  // The day the picker is showing slots for. Defaults to the first day that
  // still has a bookable slot, so a customer checking out at 7pm — or on a
  // day their provider is already booked solid — opens on the next day that
  // can actually take them rather than on a wall of grey chips.
  const activeDay = selectedDay ?? days.find(dayHasRoom) ?? days[0];

  const pick = (day: Date, slot: Slot) => {
    const when = new Date(day);
    when.setHours(slot.startHour, 0, 0, 0);
    onChange(when);
  };

  // Every window in the next seven days is spoken for. Worth saying out loud
  // rather than leaving the customer to tap seven greyed-out days and work it
  // out: it is the provider's diary that is full, not the app that is broken.
  const nothingFree = !loading && !days.some(dayHasRoom);

  return (
    <View style={s.wrap}>
      {loading ? (
        <View style={s.loading}>
          <ActivityIndicator color={colors.green900} size="small" />
          <Text style={s.loadingText}>{t('slotChecking')}</Text>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.days}
      >
        {days.map((day) => {
          const on = sameDay(day, activeDay);
          const room = dayHasRoom(day);
          const isToday = sameDay(day, now);
          const isTomorrow =
            Math.round((startOfDay(day).getTime() - startOfDay(now).getTime()) / 86_400_000) === 1;

          return (
            <TouchableOpacity
              key={day.toISOString()}
              activeOpacity={0.8}
              disabled={!room}
              style={[s.day, on && s.dayOn, !room && s.dayOff]}
              onPress={() => {
                // Moving to another day clears the slot rather than carrying
                // it over: the same window may be full or past on the new
                // day, and silently keeping a selection the customer cannot
                // see is how people end up booked for the wrong morning.
                const first = SLOTS.find((sl) => stateOf(day, sl) === 'open');
                if (first) pick(day, first);
              }}
            >
              <Text style={[s.dayName, on && s.dayTextOn]} numberOfLines={1}>
                {isToday ? t('slotToday') : isTomorrow ? t('slotTomorrow') : DAY_NAMES[day.getDay()]}
              </Text>
              <Text style={[s.dayNum, on && s.dayTextOn]}>{day.getDate()}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={s.slots}>
        {SLOTS.map((slot) => {
          const state = stateOf(activeDay, slot);
          const open = state === 'open';
          const on = value != null
            && sameDay(value, activeDay)
            && value.getHours() === slot.startHour;

          return (
            <TouchableOpacity
              key={slot.key}
              activeOpacity={0.8}
              disabled={!open}
              style={[s.slot, on && s.slotOn, !open && s.slotOff]}
              onPress={() => pick(activeDay, slot)}
            >
              <Text style={[s.slotLabel, on && s.slotTextOn]} numberOfLines={1}>
                {t(slot.labelKey)}
              </Text>
              {/* Three different things to say, and they are genuinely
                  different: the time you would arrive, "somebody already has
                  this one", and "too close to now". Collapsing the last two
                  into one word sends a customer hunting for a later day when
                  the real answer was a later hour, or the reverse. */}
              <Text style={[s.slotTime, on && s.slotTextOn]} numberOfLines={1}>
                {open
                  ? `${to12(slot.startHour)}–${to12(slot.endHour)}`
                  : state === 'full'
                    ? t('slotFull')
                    : t('slotTooSoon')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {nothingFree ? (
        <Text style={s.allFull}>{t('slotAllFull')}</Text>
      ) : value ? (
        <Text style={s.confirm} numberOfLines={1}>
          {t('slotChosen')}: {describeSlot(value, t)}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: spacing.md },

  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  loadingText: { ...typo.small, fontFamily: fonts.medium, color: colors.muted },

  days: { gap: spacing.sm, paddingRight: spacing.lg },
  day: {
    minWidth: 62, alignItems: 'center', gap: 2,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: spacing.md, paddingHorizontal: spacing.md,
  },
  dayOn: { backgroundColor: colors.green900, borderColor: colors.green900 },
  // States itself rather than fading out: a 0.4-opacity chip composites its
  // label down to around 2:1, so "which days are gone" becomes unreadable
  // exactly when someone is trying to work out which days are left.
  dayOff: { backgroundColor: colors.disabledBg, borderColor: colors.disabledBg },
  dayName: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted },
  dayNum: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.3 },
  dayTextOn: { color: colors.onAccent },

  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    // Two per row at every width, without a media query: 48% leaves room for
    // the 8dp gap and wraps cleanly on a 320dp phone.
    width: '48%', minHeight: 58, justifyContent: 'center', gap: 2,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt, paddingHorizontal: spacing.md,
  },
  slotOn: { backgroundColor: colors.green900, borderColor: colors.green900 },
  slotOff: { backgroundColor: colors.disabledBg, borderColor: colors.disabledBg },
  slotLabel: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.ink },
  slotTime: { fontSize: 12, fontFamily: fonts.semibold, color: colors.muted },
  slotTextOn: { color: colors.onAccent },

  confirm: { ...typo.small, color: colors.green900, fontFamily: fonts.bold },
  allFull: { ...typo.small, color: colors.warn, fontFamily: fonts.bold, lineHeight: 18 },
});

export default ServiceSlotPicker;
