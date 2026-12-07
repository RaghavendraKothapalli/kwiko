import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, StyleProp, ViewStyle,
} from 'react-native';
import { colors, radius, spacing, layout } from '../lib/theme';
import { Icon } from './Icon';
import { useLanguage, TranslationKey } from '../lib/LanguageContext';
import { Coords, LocationFailure, getCurrentCoords, describeCoords } from '../lib/location';

// "Use my current location" — one control, used by the customer address form,
// by checkout, and by the merchant pinning their shop.
//
// It is a row rather than a button because it has to report as well as act:
// after a successful read it keeps showing WHAT was pinned and how precise it
// is, and after a failure it keeps showing WHY, in a sentence that says what
// to do next. A button that just flashed a toast would leave someone staring
// at an unchanged form with no idea whether it worked.
//
// The address line and the coordinates are handed back separately on purpose.
// The geocoder is the part that needs a data connection and the part that
// fails most often; a pin with no street name is still the thing that gets a
// rider to the door, so a null address here is a normal success, not an error.

const FAILURE_KEY: Record<LocationFailure, TranslationKey> = {
  denied: 'locErrDenied',
  blocked: 'locErrBlocked',
  disabled: 'locErrDisabled',
  timeout: 'locErrTimeout',
  error: 'locErrGeneric',
};

export function LocationButton({
  coords,
  onResolved,
  hintKey = 'useMyLocationSub',
  style,
}: {
  /** The pin already held by the parent, if any. */
  coords?: Coords | null;
  /** `address` is null when the geocoder had nothing — the pin is still good. */
  onResolved: (coords: Coords, address: string | null) => void;
  hintKey?: TranslationKey;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<LocationFailure | null>(null);
  const [stale, setStale] = useState(false);

  // A location read can outlive the screen — the permission dialog alone can
  // sit there for as long as the user ignores it. Writing state after unmount
  // is a warning at best and a leak at worst, so every setState is gated.
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // A ref, not the `busy` state, because state read inside a handler is one
  // render behind: two taps in the same frame both see `busy === false` and
  // both start a location read. `disabled` catches the slow case; this
  // catches the fast one.
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFailure(null);

    const result = await getCurrentCoords();

    if (!result.ok) {
      running.current = false;
      if (!alive.current) return;
      setFailure(result.reason);
      setBusy(false);
      return;
    }

    if (!alive.current) {
      running.current = false;
      return;
    }
    setStale(result.stale);
    // The geocode is awaited rather than raced ahead of, so the parent gets
    // one settled answer instead of two updates a few seconds apart — the
    // second of which would land on a form the user may have started typing
    // into. describeCoords carries its own 8s ceiling and resolves to null
    // rather than rejecting, so this cannot leave the spinner running.
    const address = await describeCoords(result.coords);
    // Released only here, so a second tap cannot start a fresh read while the
    // geocode from the first is still outstanding — two in flight would hand
    // the parent two different answers seconds apart.
    running.current = false;
    if (!alive.current) return;

    onResolved(result.coords, address);
    setBusy(false);
  }, [onResolved]);

  // One state, resolved in precedence order. Deriving each row separately is
  // how you end up with a card whose heading says "Location pinned" over a
  // subtitle explaining that permission was refused.
  const state: 'busy' | 'error' | 'pinned' | 'idle' =
    busy ? 'busy' : failure ? 'error' : coords ? 'pinned' : 'idle';

  const subtitle = () => {
    if (state === 'error') return t(FAILURE_KEY[failure as LocationFailure]);
    if (state === 'pinned') {
      const bits = [
        coords?.accuracy != null ? `${t('locationWithin')} ${coords.accuracy} m` : null,
        stale ? t('locationStale') : null,
      ].filter(Boolean);
      return bits.length > 0 ? bits.join(' · ') : t('locationPinnedSub');
    }
    return t(hintKey);
  };

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={run}
      disabled={busy}
      style={[
        lb.row,
        state === 'pinned' && lb.rowPinned,
        state === 'error' && lb.rowError,
        style,
      ]}
    >
      <View
        style={[
          lb.iconWrap,
          state === 'pinned' && lb.iconWrapPinned,
          state === 'error' && lb.iconWrapError,
        ]}
      >
        {state === 'busy' ? (
          <ActivityIndicator size="small" color={colors.green900} />
        ) : (
          <Icon
            name={state === 'error' ? 'alert' : state === 'pinned' ? 'checkCircle' : 'locate'}
            size={22}
            color={state === 'error' ? colors.warn : colors.green900}
          />
        )}
      </View>

      <View style={lb.text}>
        <Text style={[lb.title, state === 'error' && lb.titleError]} numberOfLines={1}>
          {state === 'busy'
            ? t('locating')
            : state === 'pinned'
              ? t('locationPinned')
              : t('useMyLocation')}
        </Text>
        <Text style={[lb.sub, state === 'error' && lb.subError]} numberOfLines={2}>
          {subtitle()}
        </Text>
      </View>

      {state !== 'busy' ? (
        <Text style={[lb.action, state === 'error' && lb.actionError]}>
          {state === 'idle' ? t('locationUse') : t('locationUpdate')}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

const lb = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    minHeight: layout.minTarget + 16,
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1.4, borderColor: colors.line,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md,
  },
  rowPinned: { borderColor: colors.green900, backgroundColor: colors.green100 },
  rowError: { borderColor: colors.warn, backgroundColor: colors.warnBg },

  iconWrap: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  // On the pinned row the card itself is green100, so the icon well needs to
  // step away from it rather than disappear into it.
  // colors.bg, not colors.surface: on the pinned row's green100 the card
  // surface sits at 1.09:1 and the well disappears into the row it marks.
  iconWrapPinned: { backgroundColor: colors.bg },
  iconWrapError: { backgroundColor: 'rgba(0,0,0,0.30)' },

  text: { flex: 1 },
  title: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  titleError: { color: colors.warn },
  sub: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.muted, marginTop: 2, lineHeight: 16 },
  subError: { color: colors.warn },

  action: { fontSize: 12, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  actionError: { color: colors.warn },
});

export default LocationButton;
