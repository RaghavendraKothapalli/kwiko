import * as Location from 'expo-location';
import { supabase } from './supabase';

// Live delivery tracking: the partner's handset publishing where it is, and
// the arithmetic both sides use to turn that into "about 6 minutes".
//
// WHAT IS AND IS NOT SHARED, because this is somebody's real-time position
// and the honest answer matters more than the feature:
//
//   * Broadcasting runs only while a partner has an order in their hands.
//     It is started when a job is accepted and stopped the moment the order
//     is delivered or cancelled. Going offline stops it too.
//   * There is one row per partner and it is overwritten, never appended.
//     The database holds where somebody is, not where they have been — no
//     history, nothing to subpoena, nothing to leak.
//   * The policy in 010_auth_roles.sql only lets the waiting customer and
//     the dispatching shop read that row, and only while the order is live.
//     Once it is delivered, the same query returns nothing.
//
// FOREGROUND ONLY, ON PURPOSE. app.json sets isAndroidBackgroundLocationEnabled
// false, so this stops when the partner switches apps. Background location is
// a Play Store review conversation (a prominent-disclosure screen, a
// justification form, a rejection risk) and it buys very little here: a
// partner riding with the app open is the normal case, and the tracking
// screen degrades to "last seen a few minutes ago" rather than breaking.
// Revisit it if partners actually report the screen going stale in practice.

/** Metres a partner must move before a new position is written. */
const MIN_DISTANCE_M = 40;
/** And a floor on how often, so a partner stopped at a level crossing still
 *  reads as present rather than as a frozen dot. */
const MIN_INTERVAL_MS = 12_000;

/** Average moving speed for a two-wheeler on Kovvur's roads, in metres per
 *  second — about 20 km/h. Deliberately conservative: an ETA that arrives
 *  early is a nice surprise and an ETA that slips is a complaint. */
const SPEED_MPS = 5.5;
/** Minutes added to every estimate for the parts that are not riding:
 *  finding the gate, the stairs, the handover, the change. */
const HANDOVER_MINUTES = 2;

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Great-circle distance in metres.
 *
 * Haversine rather than a flat-earth approximation not because the error
 * matters over 3km — it does not — but because the flat version needs a
 * cos(latitude) correction that is the single most commonly forgotten line
 * in this kind of helper, and getting it wrong understates east-west
 * distances by about 6% at this latitude, silently.
 */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Minutes until arrival, from straight-line distance.
 *
 * NOT a routing API call. Google's Directions API would give a road distance
 * and live traffic, and it is billed per request — on a tracking screen that
 * refreshes while somebody watches it, that is a meter running against a
 * question a multiplication can answer well enough. Kovvur's road network is
 * dense and roughly grid-like, so straight-line distance under-reads the real
 * route by a fairly steady margin; the 1.3 factor below absorbs it.
 *
 * Revisit this if the service area ever spreads across the river, where the
 * straight line and the road genuinely diverge.
 */
export function etaMinutes(meters: number): number {
  const roadMeters = meters * 1.3;
  const riding = roadMeters / SPEED_MPS / 60;
  return Math.max(1, Math.round(riding + HANDOVER_MINUTES));
}

/** "1.2 km" / "400 m" — the same phrasing both sides of the delivery see. */
export function formatDistance(meters: number): string {
  if (meters < 950) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/** A position older than this is shown as "last updated a while ago" rather
 *  than as a live dot — a stale marker presented as current is worse than an
 *  honest gap, because the customer plans around it. */
export const STALE_AFTER_MS = 90_000;

export const isStale = (updatedAt: string | null | undefined): boolean => {
  if (!updatedAt) return true;
  const t = new Date(updatedAt).getTime();
  if (Number.isNaN(t)) return true;
  return Date.now() - t > STALE_AFTER_MS;
};

// ---------------------------------------------------------------------------
// Broadcasting — the partner's side
// ---------------------------------------------------------------------------

let watcher: Location.LocationSubscription | null = null;
let lastWrite = 0;
let lastPoint: LatLng | null = null;
let activeRider: string | null = null;

export type BroadcastStart =
  | { ok: true }
  | { ok: false; reason: 'denied' | 'blocked' | 'disabled' | 'error' };

/**
 * Start publishing this partner's position.
 *
 * Safe to call repeatedly — starting a broadcast that is already running for
 * the same rider is a no-op rather than a second watcher. That matters
 * because the obvious call sites (a screen focus effect, a job-accepted
 * handler, an online toggle) can all fire for the same job, and two watchers
 * writing the same row is double the battery for the same answer.
 */
export async function startBroadcast(riderId: string): Promise<BroadcastStart> {
  if (watcher && activeRider === riderId) return { ok: true };
  if (watcher) await stopBroadcast();

  try {
    const enabled = await Location.hasServicesEnabledAsync();
    if (!enabled) return { ok: false, reason: 'disabled' };

    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      return { ok: false, reason: permission.canAskAgain ? 'denied' : 'blocked' };
    }

    activeRider = riderId;
    lastWrite = 0;
    lastPoint = null;

    watcher = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        distanceInterval: MIN_DISTANCE_M,
        timeInterval: MIN_INTERVAL_MS,
      },
      (position) => {
        void publish(riderId, position);
      }
    );

    // One immediate write so the customer's screen has something to draw
    // before the partner has moved forty metres. Without it, a job accepted
    // while standing still shows "location not available yet" for a minute.
    const first = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
    if (first) await publish(riderId, first, true);

    return { ok: true };
  } catch (e) {
    console.error('[tracking] could not start broadcast:', e);
    activeRider = null;
    return { ok: false, reason: 'error' };
  }
}

async function publish(
  riderId: string,
  position: Location.LocationObject,
  force = false
): Promise<void> {
  const { latitude, longitude, accuracy, heading, speed } = position.coords;

  // Null Island. Emulators and a few cheap handsets report it when they have
  // no fix, and a customer watching their dinner sit in the Atlantic is a
  // support call, not a bug report.
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (Math.abs(latitude) < 0.0001 && Math.abs(longitude) < 0.0001)
  ) {
    return;
  }

  const point: LatLng = { lat: latitude, lng: longitude };
  const now = Date.now();

  if (!force) {
    const movedEnough = !lastPoint || distanceMeters(lastPoint, point) >= MIN_DISTANCE_M;
    const waitedEnough = now - lastWrite >= MIN_INTERVAL_MS;
    // Either condition alone is enough. Requiring both would silence a
    // partner stuck in traffic; requiring neither writes on every GPS tick
    // and flattens the battery by lunchtime.
    if (!movedEnough && !waitedEnough) return;
  }

  lastWrite = now;
  lastPoint = point;

  const { error } = await supabase.from('rider_locations').upsert(
    {
      rider_id: riderId,
      lat: Number(latitude.toFixed(6)),
      lng: Number(longitude.toFixed(6)),
      accuracy_m: typeof accuracy === 'number' && accuracy >= 0 ? Math.round(accuracy) : null,
      heading: typeof heading === 'number' && heading >= 0 ? Math.round(heading) : null,
      speed_mps: typeof speed === 'number' && speed >= 0 ? Number(speed.toFixed(1)) : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'rider_id' }
  );

  // Logged, not surfaced. A failed position write is invisible to the partner
  // and must stay that way — they are riding, and a toast about a network
  // blip is the last thing that should be competing for their attention.
  if (error) console.error('[tracking] position write failed:', error.message);
}

export async function stopBroadcast(): Promise<void> {
  if (watcher) {
    watcher.remove();
    watcher = null;
  }
  activeRider = null;
  lastPoint = null;
  lastWrite = 0;
}

/** Whether a broadcast is currently running, for UI that says so. */
export const isBroadcasting = (): boolean => watcher !== null;
