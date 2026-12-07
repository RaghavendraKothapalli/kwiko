import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { supabase } from '../lib/supabase';
import { useLanguage } from '../lib/LanguageContext';
import { mapsUrl } from '../lib/location';
import {
  distanceMeters, etaMinutes, formatDistance, isStale, LatLng,
} from '../lib/tracking';
import { colors, radius, spacing, fonts, icon as iconSize, type as typo, slopTo } from '../lib/theme';
import { Card } from './ui';
import { Icon } from './Icon';

// Where the delivery partner is, and when they will get here.
//
// WHY THERE IS NO MAP VIEW IN THIS CARD
//
// The obvious build is react-native-maps with a moving marker. It is also a
// native module, which means the app stops running in Expo Go entirely, and
// an Android map needs a Google Maps API key wired through the manifest
// before it renders anything but a grey square. That is a real cost to pay
// for a question that, in a town six kilometres across, is almost always
// "are they close?" rather than "which lane are they in?".
//
// So this card answers it three ways instead, all of them exact:
//
//   * a number of minutes, computed from the real distance between the
//     partner's current position and the customer's door;
//   * a track showing how much of the journey is behind them, with the puck
//     at its true proportional position — not an animation on a timer;
//   * and a button that opens the partner's live coordinates in whatever map
//     app the phone already has, which is a better map than one embedded here
//     and costs nothing.
//
// If a real embedded map is wanted later it is one package and one API key,
// and this card's data layer is already the thing it would draw from.
//
// STALENESS IS SHOWN, NOT HIDDEN. A position that has stopped updating —
// the partner went into a dead spot, or backgrounded the app — is labelled
// as old rather than left sitting there pretending to be current. A customer
// planning around a frozen dot is worse off than one who knows it is frozen.

interface RiderRow {
  full_name: string | null;
  phone: string | null;
  vehicle_type: string | null;
}

interface Position extends LatLng {
  updated_at: string;
}

/** How often the position is re-read when realtime is not delivering. */
const POLL_MS = 20_000;

export function LivePartnerCard({
  riderId,
  status,
  destination,
  origin,
}: {
  riderId: string | null;
  /** 'ready_for_pickup' before collection, 'picked_up' once on the way. */
  status: string;
  /** The customer's door. Without it there is no distance to report. */
  destination: LatLng | null;
  /** The shop, used only to draw how far along the journey they are. */
  origin: LatLng | null;
}) {
  const { t } = useLanguage();
  const [rider, setRider] = useState<RiderRow | null>(null);
  const [position, setPosition] = useState<Position | null>(null);

  // Forces the "how long ago" text to re-evaluate without refetching, so a
  // card left open visibly ages into its stale state rather than looking
  // fresh forever.
  const [, setTick] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!riderId) {
      setRider(null);
      return;
    }
    let live = true;
    supabase
      .from('riders')
      .select('full_name, phone, vehicle_type')
      .eq('id', riderId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        // A refusal here is the policy doing its job, not a bug: once the
        // order is delivered the customer stops being able to read this row.
        if (error) return;
        setRider((data as RiderRow) ?? null);
      });
    return () => {
      live = false;
    };
  }, [riderId]);

  const readPosition = useCallback(async () => {
    if (!riderId) return;
    const { data, error } = await supabase
      .from('rider_locations')
      .select('lat, lng, updated_at')
      .eq('rider_id', riderId)
      .maybeSingle();
    if (error || !data || !mounted.current) return;
    setPosition({
      lat: Number(data.lat),
      lng: Number(data.lng),
      updated_at: data.updated_at as string,
    });
  }, [riderId]);

  useEffect(() => {
    if (!riderId) {
      setPosition(null);
      return;
    }
    readPosition();

    // Realtime where it works, a poll underneath it regardless. The two
    // together rather than either alone: a websocket that silently drops on a
    // patchy mobile connection is exactly the situation where somebody is
    // staring at this screen, and a poll that is the only mechanism wastes
    // twenty seconds of every update.
    const channel = supabase
      .channel(`rider-pos-${riderId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rider_locations', filter: `rider_id=eq.${riderId}` },
        (payload) => {
          const row = payload.new as any;
          if (!row?.lat || !mounted.current) return;
          setPosition({
            lat: Number(row.lat),
            lng: Number(row.lng),
            updated_at: row.updated_at,
          });
        }
      )
      .subscribe();

    const poll = setInterval(() => {
      readPosition();
      setTick((n) => n + 1);
    }, POLL_MS);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [riderId, readPosition]);

  if (!riderId) return null;

  const stale = isStale(position?.updated_at);
  const metersToDoor =
    position && destination ? distanceMeters(position, destination) : null;
  const minutes = metersToDoor != null ? etaMinutes(metersToDoor) : null;

  // How much of the shop-to-door journey is behind them. Clamped, because a
  // partner who loops around the block can genuinely be further from the door
  // than the shop is, and a puck sliding off the end of its track looks
  // broken rather than honest.
  let progress = status === 'picked_up' ? 0.12 : 0;
  if (position && destination && origin) {
    const whole = distanceMeters(origin, destination);
    if (whole > 50 && metersToDoor != null) {
      progress = Math.max(0.06, Math.min(0.94, 1 - metersToDoor / whole));
    }
  }

  const callPartner = () => {
    if (rider?.phone) Linking.openURL(`tel:${rider.phone}`).catch(() => {});
  };

  const openMap = () => {
    if (position) Linking.openURL(mapsUrl(position.lat, position.lng)).catch(() => {});
  };

  return (
    <Card style={s.card}>
      <View style={s.head}>
        <View style={s.avatar}>
          <Icon name="bike" size={iconSize.md} color={colors.green900} />
        </View>
        <View style={s.headText}>
          <Text style={s.label}>{t('trackPartnerTitle')}</Text>
          <Text style={s.name} numberOfLines={1}>
            {rider?.full_name || t('dGreeting')}
          </Text>
        </View>
        {rider?.phone ? (
          <TouchableOpacity
            style={s.callBtn}
            onPress={callPartner}
            hitSlop={slopTo(40)}
            accessibilityLabel={t('trackCallPartner')}
          >
            <Icon name="phone" size={iconSize.sm} color={colors.onAccent} />
          </TouchableOpacity>
        ) : null}
      </View>

      {position ? (
        <>
          <View style={s.etaRow}>
            <View style={s.etaBlock}>
              {minutes != null ? (
                <>
                  <Text style={s.etaValue}>
                    {minutes <= 1 ? t('trackArrivingNow') : `${minutes}`}
                  </Text>
                  {minutes > 1 ? (
                    <Text style={s.etaUnit}>{t('minutesWord')}</Text>
                  ) : null}
                </>
              ) : (
                <Text style={s.etaValue}>
                  {status === 'picked_up' ? t('trackOnTheWay') : t('trackHeadingToShop')}
                </Text>
              )}
            </View>
            {metersToDoor != null ? (
              <Text style={s.distance}>
                {t('trackAboutAway')} {formatDistance(metersToDoor)}
              </Text>
            ) : null}
          </View>

          {/* The journey, with the puck where they actually are. */}
          <View style={s.track}>
            <View style={s.trackLine} />
            <View style={[s.trackFill, { width: `${Math.round(progress * 100)}%` }]} />
            <View style={[s.puck, { left: `${Math.round(progress * 100)}%` }]}>
              <Icon name="bike" size={13} color={colors.onAccent} />
            </View>
          </View>
          <View style={s.trackEnds}>
            <Text style={s.trackEndText}>{t('theShop')}</Text>
            <Text style={s.trackEndText}>{t('yourAddress')}</Text>
          </View>

          {stale ? (
            <View style={s.staleRow}>
              <Icon name="info" size={iconSize.xs} color={colors.warn} />
              <Text style={s.staleText}>{t('trackLocationStale')}</Text>
            </View>
          ) : null}

          <TouchableOpacity style={s.mapBtn} onPress={openMap} activeOpacity={0.85}>
            <Icon name="navigate" size={iconSize.sm} color={colors.green900} />
            <Text style={s.mapBtnText}>{t('liveView')}</Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={s.waiting}>
          <Text style={s.waitingText}>{t('trackNoLocation')}</Text>
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: spacing.lg },

  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.green100, alignItems: 'center', justifyContent: 'center',
  },
  headText: { flex: 1, gap: 2 },
  label: { ...typo.tiny, color: colors.faint },
  name: { ...typo.h3, color: colors.ink },
  callBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center',
  },

  etaRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  etaBlock: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  etaValue: { ...typo.hero, color: colors.green900 },
  etaUnit: { ...typo.body, color: colors.muted },
  distance: { ...typo.small, color: colors.muted },

  track: { height: 22, justifyContent: 'center' },
  trackLine: {
    position: 'absolute', left: 0, right: 0, height: 4,
    borderRadius: 2, backgroundColor: colors.track,
  },
  trackFill: {
    position: 'absolute', left: 0, height: 4,
    borderRadius: 2, backgroundColor: colors.green900,
  },
  puck: {
    position: 'absolute',
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.yellow,
    alignItems: 'center', justifyContent: 'center',
    // Pulls the puck back by half its own width so its CENTRE sits on the
    // percentage, not its left edge — otherwise it reads as permanently
    // ahead of where the partner is, and finishes hanging off the end.
    marginLeft: -11,
  },
  trackEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -spacing.sm },
  trackEndText: { ...typo.tiny, color: colors.faint },

  staleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  staleText: { flex: 1, ...typo.small, color: colors.warn },

  mapBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, paddingVertical: 12,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.green900,
  },
  mapBtnText: { ...typo.small, color: colors.green900, fontFamily: fonts.bold },

  waiting: { paddingVertical: spacing.md },
  waitingText: { ...typo.small, color: colors.muted, textAlign: 'center' },
});

export default LivePartnerCard;
