import { supabase } from './supabase';
import { TranslationKey } from './LanguageContext';

// Everything both sides of a booking need to agree on.
//
// This file exists because two screens now describe the same four windows to
// two different people — the customer's picker at checkout, and the
// provider's schedule — and the one thing that must never happen is the two
// of them disagreeing about what "morning" means. A customer told 8–11 and a
// cleaner told 9–12 is not a display bug, it is a missed appointment.
//
// The slot definitions used to live inside ServiceSlotPicker. They moved here
// the moment a second screen needed them, rather than being copied.

/** How far ahead the first bookable slot must be. */
export const LEAD_HOURS = 2;

/** Days offered, including today. */
export const HORIZON_DAYS = 7;

/** What a shop takes per window before 009 has been run, or for a shop row
 *  that somehow has no value. Matches the column default deliberately — two
 *  places that both have to guess should guess the same thing. */
export const DEFAULT_SLOT_CAPACITY = 2;

export interface Slot {
  key: string;
  labelKey: TranslationKey;
  /** Local hour the visit window opens. */
  startHour: number;
  endHour: number;
}

// Windows rather than exact times, because a three-hour arrival window is a
// promise a small local provider can actually keep, and "we will be there at
// 10:15" is not. The bounds sit inside both seed providers' opening hours.
export const SLOTS: Slot[] = [
  { key: 'morning',   labelKey: 'slotMorning',   startHour: 8,  endHour: 11 },
  { key: 'midday',    labelKey: 'slotMidday',    startHour: 11, endHour: 14 },
  { key: 'afternoon', labelKey: 'slotAfternoon', startHour: 14, endHour: 17 },
  { key: 'evening',   labelKey: 'slotEvening',   startHour: 17, endHour: 20 },
];

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const slotForHour = (hour: number) => SLOTS.find((s) => s.startHour === hour);

export const to12 = (h: number) => (h % 12 === 0 ? 12 : h % 12);

/** "8–11am", "2–5pm" — the window as a customer would say it out loud. */
export const slotRangeLabel = (slot: Slot) =>
  `${to12(slot.startHour)}–${to12(slot.endHour)}${slot.endHour > 12 ? 'pm' : 'am'}`;

/**
 * The key a booking is counted under.
 *
 * Deliberately a local-time string rather than an ISO timestamp. A slot is a
 * wall-clock fact — "Tuesday morning" — and toISOString() would convert it to
 * UTC, which in IST (+5:30) drags the 8am window back to 02:30 the same day
 * and silently splits one slot across two date buckets the moment anything
 * about the timezone changes underneath it.
 */
export const slotKey = (when: Date) =>
  `${when.getFullYear()}-${when.getMonth()}-${when.getDate()}-${when.getHours()}`;

/**
 * How many live bookings this provider already holds in each window.
 *
 * Counts ORDERS, not items: a customer booking a clean and a sofa shampoo in
 * one visit is one person turning up at one house, not two jobs. Cancelled
 * orders are excluded because a cancelled booking has given its slot back —
 * that is the entire point of cancelling.
 *
 * Returns an empty map on failure rather than throwing. A picker that cannot
 * reach the server should offer the slots and let placeOrder be the gate; the
 * alternative is a customer staring at a screen where every window says Full
 * because the network blinked, which is a worse lie than the one it prevents.
 */
export async function fetchSlotLoad({
  shopId,
  from,
  days = HORIZON_DAYS,
}: {
  shopId: string;
  from: Date;
  days?: number;
}): Promise<Record<string, number>> {
  const start = startOfDay(from);
  const end = new Date(start);
  end.setDate(start.getDate() + days);

  const { data, error } = await supabase
    .from('orders')
    .select('scheduled_for')
    .eq('shop_id', shopId)
    .not('scheduled_for', 'is', null)
    .neq('status', 'cancelled')
    .gte('scheduled_for', start.toISOString())
    .lt('scheduled_for', end.toISOString());

  if (error) {
    console.error('[slots] load failed:', error.message);
    return {};
  }

  const tally: Record<string, number> = {};
  for (const row of (data ?? []) as { scheduled_for: string | null }[]) {
    if (!row.scheduled_for) continue;
    const when = new Date(row.scheduled_for);
    if (Number.isNaN(when.getTime())) continue;
    const key = slotKey(when);
    tally[key] = (tally[key] ?? 0) + 1;
  }
  return tally;
}

/** What this shop is willing to take per window. One column, its own function,
 *  because the picker needs it before it can decide what to grey out and the
 *  checkout screen has no other reason to have fetched the shop row. */
export async function fetchSlotCapacity(shopId: string): Promise<number> {
  const { data, error } = await supabase
    .from('shops')
    .select('slot_capacity')
    .eq('id', shopId)
    .maybeSingle();

  if (error || !data) {
    // Includes the case where 009 has not been run yet and the column does
    // not exist. Falling back to the default keeps booking working rather
    // than blocking every slot on a missing migration.
    if (error) console.error('[slots] capacity failed:', error.message);
    return DEFAULT_SLOT_CAPACITY;
  }
  const n = Number((data as { slot_capacity?: number }).slot_capacity);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_SLOT_CAPACITY;
}

/**
 * Is this slot still bookable, on both counts?
 *
 * Two independent reasons a window can be closed, and they are shown
 * differently on purpose: too soon is a fact about the clock and resolves by
 * picking a later day, full is a fact about the provider and does not.
 */
export type SlotState = 'open' | 'tooSoon' | 'full';

export function slotState({
  day,
  slot,
  now,
  load,
  capacity,
}: {
  day: Date;
  slot: Slot;
  now: Date;
  load: Record<string, number>;
  capacity: number;
}): SlotState {
  const when = new Date(day);
  when.setHours(slot.startHour, 0, 0, 0);

  if (when.getTime() < now.getTime() + LEAD_HOURS * 3_600_000) return 'tooSoon';
  if ((load[slotKey(when)] ?? 0) >= capacity) return 'full';
  return 'open';
}

/** "Tomorrow, 2–5pm" — what the confirmation line and the order summary say. */
export function describeSlot(when: Date, t: (k: TranslationKey) => string): string {
  const today = startOfDay(new Date());
  const day = startOfDay(when);
  const dayDiff = Math.round((day.getTime() - today.getTime()) / 86_400_000);

  const dayLabel = dayDiff === 0
    ? t('slotToday')
    : dayDiff === 1
      ? t('slotTomorrow')
      : `${DAY_NAMES[when.getDay()]} ${when.getDate()} ${MONTHS[when.getMonth()]}`;

  const slot = slotForHour(when.getHours());
  if (!slot) return dayLabel;

  return `${dayLabel}, ${slotRangeLabel(slot)}`;
}
