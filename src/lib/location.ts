import * as Location from 'expo-location';

// The device-location layer. Everything that touches GPS goes through here,
// so the screens deal in one small typed result instead of each one
// re-implementing permission handling, timeouts and geocoding.
//
// Three things this file exists to get right, all of them learned from what
// actually happens on a phone in a small town rather than from the docs:
//
//  1. It never throws. A location read fails constantly in the real world —
//     permission refused, GPS switched off, no sky view inside a shop, no
//     data connection for the geocoder — and every one of those is a normal
//     Tuesday, not an exception. The caller gets a tagged result and shows a
//     sentence; nothing crashes a checkout.
//  2. It always terminates. getCurrentPositionAsync will sit there forever on
//     a handset with location on but no fix, which on a form reads as a
//     spinner that never stops. Every read is raced against a timeout, and a
//     timeout falls back to the last known fix before giving up.
//  3. Coordinates and the address line are separate results. The geocoder is
//     the part that needs the network, and it is the part most likely to
//     fail — but a fix with no street name is still worth keeping, because
//     the coordinates are what actually get the rider to the door.

export interface Coords {
  lat: number;
  lng: number;
  /** Radius of 68% confidence in metres, as the OS reports it. */
  accuracy: number | null;
}

export type LocationFailure =
  /** The user said no. Ask again next time — they may have mis-tapped. */
  | 'denied'
  /** Refused permanently; only the OS settings screen can undo it. */
  | 'blocked'
  /** Location services are switched off device-wide. */
  | 'disabled'
  /** No fix in time and no cached one either — usually indoors. */
  | 'timeout'
  | 'error';

export type LocationResult =
  | { ok: true; coords: Coords; stale: boolean }
  | { ok: false; reason: LocationFailure };

// 12s: long enough for a cold GPS fix outdoors, short enough that a user
// standing in a concrete-roofed kirana gets an answer instead of a spinner.
const FIX_TIMEOUT_MS = 12_000;
// The geocoder is a network call on Android and a fast local one on iOS.
// Either way, an address line is a nicety and must never hold up the fix.
const GEOCODE_TIMEOUT_MS = 8_000;

// Settled outcome of a raced promise. Timeout and rejection are kept APART
// rather than both collapsing to null: expo-location rejects with a real
// reason — services switched off, permission pulled from the notification
// shade mid-call, no hardware — and folding those into "timed out" would tell
// someone standing indoors with location disabled to go outside and try
// again, which will never work.
type Settled<T> =
  | { kind: 'value'; value: T }
  | { kind: 'timeout' }
  | { kind: 'rejected'; error: unknown };

/** Never hangs, never rejects, never settles twice. */
function race<T>(promise: Promise<T>, ms: number): Promise<Settled<T>> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: Settled<T>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ kind: 'timeout' }), ms);
    promise.then(
      (value) => finish({ kind: 'value', value }),
      (error) => finish({ kind: 'rejected', error })
    );
  });
}

/** The value, or null for either a timeout or a rejection. */
const valueOf = <T,>(s: Settled<T>): T | null => (s.kind === 'value' ? s.value : null);

// (0, 0) is in the Atlantic. Emulators and a few cheap handsets report it when
// they have no fix at all, and saving it would send a rider to Null Island.
const isRealFix = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001);

const toCoords = (p: Location.LocationObject | null): Coords | null => {
  if (!p?.coords) return null;
  const { latitude, longitude, accuracy } = p.coords;
  if (!isRealFix(latitude, longitude)) return null;
  return {
    lat: Number(latitude.toFixed(6)),
    lng: Number(longitude.toFixed(6)),
    accuracy: typeof accuracy === 'number' && accuracy >= 0 ? Math.round(accuracy) : null,
  };
};

/**
 * Ask for permission if needed, then read the device's position.
 *
 * `stale: true` means the fix came from the OS cache rather than from the
 * radio just now — still worth offering, but the UI should say so rather than
 * present a half-hour-old position as "you are here".
 */
export async function getCurrentCoords(): Promise<LocationResult> {
  try {
    // Ask about the switch before asking about permission: being told "we
    // could not find you" when location is simply turned off is the most
    // confusing version of this failure.
    const services = await race(Location.hasServicesEnabledAsync(), 4000);
    if (services.kind === 'value' && services.value === false) {
      return { ok: false, reason: 'disabled' };
    }

    // Raced like everything else. The permission dialog can be dismissed by a
    // system overlay or left unanswered while the app is backgrounded, and on
    // Android the result is not always delivered afterwards — an unraced await
    // here would leave the button spinning forever with its retry disabled,
    // which is the one failure mode this file exists to prevent.
    let permission = await race(Location.requestForegroundPermissionsAsync(), 60_000);
    if (permission.kind !== 'value') {
      // A timeout here is an UNANSWERED question, not a failure — the dialog
      // may simply have sat there while a customer was served, and the answer
      // may well have been "allow". getForegroundPermissionsAsync only reads
      // the current state and never shows a dialog, so it settles at once and
      // tells us what actually happened instead of guessing.
      console.error('[location] permission request did not settle:', permission);
      permission = await race(Location.getForegroundPermissionsAsync(), 4000);
      if (permission.kind !== 'value') return { ok: false, reason: 'error' };
    }
    if (permission.value.status !== 'granted') {
      // canAskAgain false means the system dialog will never appear again, so
      // the only way forward is the OS settings screen — a different sentence
      // to the user, hence a different reason here.
      return { ok: false, reason: permission.value.canAskAgain ? 'denied' : 'blocked' };
    }

    const fresh = await race(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      FIX_TIMEOUT_MS
    );
    const freshCoords = toCoords(valueOf(fresh));
    if (freshCoords) return { ok: true, coords: freshCoords, stale: false };

    // No fresh fix. A cached one beats nothing at all for someone standing
    // indoors filling in their address — but only a RECENT and reasonably
    // tight one. An unbounded getLastKnownPositionAsync will happily return
    // where the handset was yesterday, and this value gets written to the
    // database as the delivery pin: a shop owner tapping this inside a
    // concrete-roofed shed would otherwise pin their shop at their house.
    // 100m, not 500. This value gets written to the database as somebody's
    // door or somebody's shop, and in a town the size of Kovvur 500m is the
    // wrong end of the street — a cached fix that loose is not worth pinning,
    // and refusing it just means the person taps again outside.
    const last = await race(
      Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 100 }),
      3000
    );
    const lastCoords = toCoords(valueOf(last));
    if (lastCoords) return { ok: true, coords: lastCoords, stale: true };

    // A rejection is not a timeout. getCurrentPositionAsync rejects outright
    // when services were switched off after the probe above, or when
    // permission is revoked mid-call, and "step outside and try again" is the
    // wrong advice for both.
    if (fresh.kind === 'rejected') {
      console.error('[location] position read rejected:', fresh.error);
      return { ok: false, reason: 'error' };
    }
    return { ok: false, reason: 'timeout' };
  } catch (e) {
    console.error('[location] read failed:', e);
    return { ok: false, reason: 'error' };
  }
}

/**
 * Turn coordinates into something a person would write on an envelope.
 * Returns null when the geocoder has nothing — the caller keeps the
 * coordinates either way.
 */
// Lowercased, punctuation-flattened, single-spaced — so "12-3-45," and
// "12 3 45" compare equal, which is the shape Android actually returns.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function describeCoords(coords: Coords): Promise<string | null> {
  try {
    const settled = await race(
      Location.reverseGeocodeAsync({ latitude: coords.lat, longitude: coords.lng }),
      GEOCODE_TIMEOUT_MS
    );
    const place = valueOf(settled)?.[0];
    if (!place) return null;

    // Ordered the way an address is written in India: the specific bit first,
    // the administrative bits after. `district` is the locality (Andhra
    // Pradesh geocodes tend to fill it where `street` is empty), and both
    // `city` and `subregion` are included because rural mandals often only
    // populate one of them.
    //
    // `||` rather than `??` on the city: some Android geocoding backends
    // return an empty string for a locality they do not know rather than
    // null, and `??` would accept that "" and never consult `subregion` —
    // which in a rural mandal is frequently the only administrative field
    // that is filled in at all.
    const parts = [
      place.name,
      place.street,
      place.district,
      place.city || place.subregion,
      place.postalCode,
    ];

    // Android repeats itself freely: `name` and `street` are often the same
    // string, and `city` often echoes `district`. De-duplicating that is
    // fiddlier than it looks, and three earlier attempts each got it wrong:
    //
    //  - Checking containment in one direction only left the commonest shape
    //    here duplicated — name "12-3-45" beside street "12-3-45, Main Road".
    //  - Replacing the shorter part IN PLACE fixed that but inherited the
    //    dropped part's POSITION, so name "Kovvur" + city "Kovvur Rural" put
    //    the district in slot 0 and printed it ahead of the street.
    //  - Replacing and then moving on also stopped comparing, so
    //    "Kovvur Main Road" could absorb "Kovvur" and leave "Main Road"
    //    sitting there — the exact redundancy this exists to remove.
    //
    // So: collect everything first, then prune in one pass where each part is
    // compared against every other. The survivor keeps ITS OWN position, which
    // is what preserves specific-before-administrative ordering.
    //
    // Matching is on token boundaries, not raw substrings. Andhra Pradesh
    // toponyms collide constantly at three to five characters — ram/gram,
    // pet/peta, kot/kota, nag/nagar — and a bare `includes` deletes a
    // premises called "Ram" because the road is "Gram Panchayat Road".
    const kept = parts
      .map((raw) => raw?.trim())
      .filter((part): part is string => !!part && !!norm(part))
      .map((part) => ({ part, key: ` ${norm(part)} ` }));

    const line = kept
      .filter((entry, i) =>
        !kept.some((other, j) => {
          if (i === j) return false;
          if (!other.key.includes(entry.key)) return false;
          // The longer part wins; on an exact tie the earlier one wins, so
          // two identical parts never delete each other.
          return other.key.length > entry.key.length || j < i;
        })
      )
      .map((entry) => entry.part);

    const text = line.join(', ').trim();
    return text.length > 0 ? text : null;
  } catch (e) {
    console.error('[location] reverse geocode failed:', e);
    return null;
  }
}

/** A short "12.3456, 78.9012" for when there is no address line to show. */
export const formatCoords = (coords: Coords) =>
  `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;

/**
 * A maps URL for a pin. Used for "take me to this customer" on the merchant
 * side, and for "how do I get to this shop" on the customer side.
 *
 * The universal Google Maps web URL rather than a `geo:` intent on purpose:
 * it opens the Maps app when it is installed and the browser when it is not,
 * on both platforms, with no per-platform branching and no dead link on a
 * handset that never had Maps.
 */
// No label parameter: the Maps URL scheme only accepts a real Google place id
// alongside the coordinates, and passing a shop name there silently drops the
// pin somewhere else entirely. Coordinates alone are exact and always correct.
export const mapsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** Turn-by-turn to a pin, for the rider or the shop owner delivering. */
export const directionsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
