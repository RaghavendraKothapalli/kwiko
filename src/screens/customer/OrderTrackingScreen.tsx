import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Linking, TouchableOpacity, TextInput,
  ImageBackground, Image,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { fetchNextOrderSuggestions } from '../../lib/suggestions';
import { colors, radius, spacing, type as typo, money, slopTo, formatDateTime } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';
import { SUPPORT_PHONE, SUPPORT_WHATSAPP } from '../../lib/config';
import { Card, DarkStatusBar, LoadingView, Divider, DetailRow } from '../../components/ui';
import { ProductRail } from '../../components/ProductRail';
import { describeSlot } from '../../components/ServiceSlotPicker';
import { tileForCategory } from '../../components/art';
import { OrderStatus, Product } from '../../lib/types';
import { LivePartnerCard } from '../../components/LivePartnerCard';

// The screen a customer actually sits on. Everything else in the app is
// visited once per order; this one is opened again and again for the twenty
// minutes an order is out, which makes it the most-looked-at surface Kwiko
// has and the right place to spend design effort.
//
// It is deliberately NOT a map. A live GPS dot needs a rider handset app, a
// maps key, a billing account and a tracking table — none of which exist yet
// — and a fake moving dot is worse than no dot. What it does instead is show
// the same three facts a map is really being read for: how long, where it is
// in the journey, and who to call if something is wrong. The route strip
// gives the shape of the trip, the stepper gives the truth, and both update
// live over Realtime the moment the shop or the rider taps a button.

const STAGES: {
  key: OrderStatus;
  titleKey: TranslationKey;
  subKey: TranslationKey;
  icon: IconName;
}[] = [
  { key: 'placed', titleKey: 'stagePlaced', subKey: 'stagePlacedSub', icon: 'checkCircle' },
  { key: 'preparing', titleKey: 'stagePreparing', subKey: 'stagePreparingSub', icon: 'clock' },
  { key: 'ready_for_pickup', titleKey: 'stageReady', subKey: 'stageReadySub', icon: 'bag' },
  { key: 'picked_up', titleKey: 'stagePickedUp', subKey: 'stagePickedUpSub', icon: 'bike' },
  { key: 'delivered', titleKey: 'stageDelivered', subKey: 'stageDeliveredSub', icon: 'check' },
];

// 'confirmed' shares the "order received" stage with 'placed'.
const stageIndexFor = (status: OrderStatus) => {
  if (status === 'confirmed') return 0;
  const i = STAGES.findIndex((stage) => stage.key === status);
  return i;
};

// Small-town amounts. Blinkit's ₹20/₹30/₹50 is a metro ladder; on a ₹300
// kirana order in Kovvur the first rung has to be reachable or the whole
// card reads as a demand rather than an offer.
const TIP_OPTIONS = [10, 20, 30];

const DEFAULT_MINUTES = 30;

interface OrderItemRow {
  id: string;
  quantity: number;
  product_name_snapshot: string;
  unit_price: number;
  line_total: number;
  product_id: string | null;
  products?: { category: string | null } | { category: string | null }[] | null;
}

interface OrderRow {
  id: string;
  status: OrderStatus;
  total_amount: number;
  goods_total: number;
  delivery_fee: number;
  created_at: string;
  notes: string | null;
  shop_id: string;
  /** Set on a service booking, null on anything delivered. Its presence is
   *  what switches this screen from a countdown to an appointment. */
  scheduled_for: string | null;
  /** The delivery partner who took this job, once somebody has. Null until
   *  then, which is what the live card keys off. */
  rider_id: string | null;
  shops?: { name: string; lat: number | null; lng: number | null; delivery_minutes: number | null }
    | { name: string; lat: number | null; lng: number | null; delivery_minutes: number | null }[]
    | null;
  addresses?: { label: string | null; full_address: string; landmark: string | null; lat: number | null; lng: number | null }
    | { label: string | null; full_address: string; landmark: string | null; lat: number | null; lng: number | null }[]
    | null;
  order_items?: OrderItemRow[] | null;
}

const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? rel[0] ?? null : rel ?? null;

/** Straight-line kilometres. Not the road distance — and labelled that way
 *  in the UI — but in a town six kilometres across it is close enough to
 *  answer the only question anyone is asking, which is "is it near?". */
const haversineKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
};

export default function OrderTrackingScreen({ route, navigation }: any) {
  const { orderId } = route.params;
  const { t } = useLanguage();
  const { toast } = useToast();
  const { customerId, phone } = useAuth();

  const [order, setOrder] = useState<OrderRow | null>(null);
  const [status, setStatus] = useState<OrderStatus | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Tip lives in a column added by 005_tracking.sql. The app has to work on a
  // database where that migration has not been run yet, so it is fetched on
  // its own and the whole section disappears if the column is missing rather
  // than taking the screen down with it.
  const [tip, setTip] = useState(0);
  const [tipSupported, setTipSupported] = useState(false);
  const tipSeq = useRef(0);

  const [instructions, setInstructions] = useState('');
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const [summaryOpen, setSummaryOpen] = useState(false);

  const [again, setAgain] = useState<Product[]>([]);
  const [popular, setPopular] = useState<Product[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(true);

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  // ---------------------------------------------------------------- load
  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('orders')
      .select(
        'id, status, total_amount, goods_total, delivery_fee, created_at, notes, shop_id, scheduled_for, rider_id, ' +
          'shops ( name, lat, lng, delivery_minutes ), ' +
          'addresses ( label, full_address, landmark, lat, lng ), ' +
          'order_items ( id, quantity, product_name_snapshot, unit_price, line_total, product_id, products ( category ) )'
      )
      .eq('id', orderId)
      .maybeSingle();

    if (error) {
      console.error('[Tracking] order load failed:', error.message);
      // Never leave the screen spinning: a placed order that cannot be read
      // is still a placed order, and the stepper is the important part.
      setStatus((prev) => prev ?? 'placed');
      return;
    }
    if (data) {
      setOrder(data as unknown as OrderRow);
      setStatus((data as any).status as OrderStatus);
      setInstructions(((data as any).notes as string | null) ?? '');
    } else {
      setStatus('placed');
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  // Its own query, and allowed to fail. See the note on `tipSupported`.
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('tip_amount')
        .eq('id', orderId)
        .maybeSingle();
      if (error) {
        setTipSupported(false);
        return;
      }
      setTipSupported(true);
      setTip(Number((data as any)?.tip_amount ?? 0));
    })();
  }, [orderId]);

  useEffect(() => {
    const channel = supabase
      .channel(`order-${orderId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` },
        (payload) => setStatus((payload.new as { status: OrderStatus }).status)
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [orderId]);

  // The countdown has to move on its own or "arriving in 12 minutes" sits
  // there saying 12 for the whole delivery.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Suggestions load once, and only AFTER the order itself has loaded.
  //
  // The wait is the whole point: `boughtBefore` ranks the customer's most
  // recent orders first, and the most recent order is the one they are
  // watching arrive on this very screen. Without excluding its items, the
  // "order it again" rail opens by offering back the milk that is currently
  // in a bag on a bike. They are excluded from BOTH rails.
  const suggestRun = useRef(false);
  useEffect(() => {
    if (suggestRun.current) return;
    // Gate on `status`, not on `order`. Both the error path and the
    // no-such-row path set a status and leave `order` null, and gating on
    // `order` left the rails showing a skeleton that never resolved. With no
    // order to read, the exclude list is simply empty — which is the right
    // answer, not a reason to show nothing forever.
    if (!status) return;
    suggestRun.current = true;
    const thisOrder = ((order?.order_items ?? []) as { product_id: string | null }[])
      .map((i) => i.product_id)
      .filter(Boolean) as string[];
    (async () => {
      const { again: a, popular: p } = await fetchNextOrderSuggestions({
        customerId,
        excludeIds: thisOrder,
        limit: 10,
      });
      setAgain(a);
      setPopular(p);
      setSuggestLoading(false);
    })();
  }, [customerId, status, order]);

  // --------------------------------------------------------------- derived
  const shop = one(order?.shops);
  const address = one(order?.addresses);
  const items = order?.order_items ?? [];

  const cancelled = status === 'cancelled';
  const delivered = status === 'delivered';
  const currentIndex = cancelled ? -1 : stageIndexFor(status ?? 'placed');
  const activeStage = currentIndex >= 0 ? STAGES[currentIndex] : null;
  const inFlight = !cancelled && !delivered;

  const minutesLeft = useMemo(() => {
    if (!order?.created_at) return null;
    const placed = new Date(order.created_at).getTime();
    // A handset with a wrong clock is common and a malformed timestamp is
    // possible; both used to reach the screen as "Arriving in NaN minutes" or
    // "Arriving in 412 minutes". Neither is a number worth printing, so both
    // fall through to the vaguer, always-true copy.
    if (!Number.isFinite(placed)) return null;
    const promised = shop?.delivery_minutes ?? DEFAULT_MINUTES;
    const left = Math.round((placed + promised * 60_000 - now) / 60_000);
    if (!Number.isFinite(left)) return null;
    // Never promise longer than the shop's own promise, however far the
    // device clock has drifted behind.
    return Math.min(left, promised);
  }, [order?.created_at, shop?.delivery_minutes, now]);

  // A booked visit, rather than a delivery on its way.
  const scheduled = useMemo(() => {
    if (!order?.scheduled_for) return null;
    const d = new Date(order.scheduled_for);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [order?.scheduled_for]);

  // Past the shop's own promise and still not delivered. Worth saying out
  // loud: a customer who can see the app knows it is late trusts the app more
  // than one who is left to work it out from a countdown that stopped moving.
  // Said once, in a band, in amber — late is not broken, and a red bar over a
  // delivery that is still coming reads as a cancellation.
  //
  // A booking is never "late" against the twenty-minute delivery clock, only
  // against its own slot — so the band waits until the window itself has
  // passed rather than firing an hour after a customer books next Thursday.
  const runningLate = scheduled
    ? inFlight && now > scheduled.getTime() + 3 * 3_600_000
    : inFlight && minutesLeft != null && minutesLeft <= 0;

  const etaLine = useMemo(() => {
    if (cancelled) return t('cancelledNote');
    if (delivered) return t('etaDelivered');
    // An appointment states its window; it does not count down. "Arriving in
    // 12 minutes" under a house painting booked for Thursday is the single
    // most wrong sentence this screen could print.
    if (scheduled) return describeSlot(scheduled, t);
    if (minutesLeft == null) return t('etaSoon');
    // Past the promise, stop counting down into negative numbers and say the
    // true thing instead. A customer watching "-4 minutes" loses trust in
    // every other number on the screen.
    if (minutesLeft <= 0) return t('etaAnyMinute');
    return `${t('etaArrivingIn')} ${minutesLeft} ${minutesLeft === 1 ? t('minuteWord') : t('minutesWord')}`;
  }, [cancelled, delivered, scheduled, minutesLeft, t]);

  const distanceKm = useMemo(() => {
    if (shop?.lat == null || shop?.lng == null) return null;
    if (address?.lat == null || address?.lng == null) return null;
    return haversineKm(shop.lat, shop.lng, address.lat, address.lng);
  }, [shop?.lat, shop?.lng, address?.lat, address?.lng]);

  // How far along the route strip the bike sits. Not a GPS position — it is
  // the stage, drawn as a distance, and the copy beside it says so.
  const journey = cancelled ? 0 : Math.min(1, Math.max(0, currentIndex / (STAGES.length - 1)));

  const shortId = String(orderId).slice(0, 8).toUpperCase();

  // ---------------------------------------------------------------- actions
  const saveTip = async (amount: number) => {
    const next = tip === amount ? 0 : amount;
    const previous = tip;
    const seq = (tipSeq.current += 1);
    setTip(next);   // optimistic: the chips must respond on the tap
    const { error } = await supabase
      .from('orders')
      .update({ tip_amount: next })
      .eq('id', orderId);

    // A later tap has already been issued, so this response — success or
    // failure — is about a value the customer has moved on from. Rolling back
    // here would show ₹0 for a ₹20 tip the server actually holds.
    if (seq !== tipSeq.current) return;

    if (error) {
      setTip(previous);
      toast(t('tipFailed'), 'error');
      return;
    }
    toast(next > 0 ? `${t('tipAdded')} ${money(next)}` : t('tipRemoved'), 'success');
  };

  const saveInstructions = async () => {
    setSavingNote(true);
    const text = instructions.trim();
    const { error } = await supabase
      .from('orders')
      .update({ notes: text || null })
      .eq('id', orderId);
    setSavingNote(false);
    if (error) {
      toast(t('noteFailed'), 'error');
      return;
    }
    setInstructionsOpen(false);
    toast(t('noteSaved'), 'success');
  };

  const openWhatsApp = () => {
    const text = encodeURIComponent(`${t('waPrefill')} #${shortId}`);
    Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}?text=${text}`).catch(() => {
      toast(t('waFailed'), 'error');
    });
  };

  if (!status) return <LoadingView />;

  // ------------------------------------------------------------------ view
  return (
    <View style={s.container}>
      <DarkStatusBar />

      {/* The band stays put while everything scrolls under it, so the ETA is
          readable at any scroll position — the one number people reopen the
          app to check. */}
      <View style={[s.header, cancelled && s.headerCancelled]}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
          hitSlop={slopTo(42)}
        >
          <Icon name="chevronLeft" size={20} color={colors.onDark} />
        </TouchableOpacity>

        <View style={s.headerText}>
          <Text style={s.headerEyebrow} numberOfLines={1}>
            {/* No `?? 'stagePlaced'` fallback: a status this build does not
                know about is not "Order placed", and saying so confidently is
                worse than saying something vaguer and true. */}
            {cancelled
              ? t('statusCancelled')
              : activeStage
                ? t(activeStage.titleKey)
                : t('statusInProgress')}
          </Text>
          <Text style={s.headerTitle} numberOfLines={1}>{etaLine}</Text>
        </View>

        {inFlight ? (
          <View style={s.livePill}>
            <View style={s.liveDot} />
            <Text style={s.liveText}>{t('liveWord')}</Text>
          </View>
        ) : null}
      </View>

      {/* Outside the ScrollView, directly under the band: an order that has
          slipped its promise should say so where the ETA is, not somewhere
          the customer has to scroll to find. */}
      {runningLate ? (
        <View style={s.lateBanner}>
          <Icon name="clock" size={14} color={colors.lateFg} />
          <Text style={s.lateText} numberOfLines={1}>{t('etaRunningLate')}</Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ---------------- Route strip ---------------- */}
        {!cancelled ? (
          <Card style={s.routeCard}>
            <View style={s.routeRow}>
              <View style={s.routeEnd}>
                <View style={s.routeWell}>
                  <Icon name="shops" size={20} color={colors.green900} />
                </View>
                <Text style={s.routeLabel} numberOfLines={1}>
                  {shop?.name ?? t('theShop')}
                </Text>
              </View>

              <View style={s.routeTrack}>
                <View style={s.routeLine} />
                <View style={[s.routeLineDone, { width: `${journey * 100}%` }]} />
                <View
                  style={[
                    s.routeBike,
                    // Inset by half the puck so it never overhangs either pin.
                    { left: `${journey * 100}%`, marginLeft: -17 },
                  ]}
                >
                  <Icon name={delivered ? 'check' : 'bike'} size={17} color={colors.onAccent} />
                </View>
              </View>

              <View style={s.routeEnd}>
                <View style={s.routeWell}>
                  <Icon name="pin" size={20} color={colors.goldSoft} />
                </View>
                <Text style={s.routeLabel} numberOfLines={1}>
                  {address?.label?.trim() || t('yourAddress')}
                </Text>
              </View>
            </View>

            <View style={s.routeMeta}>
              <Icon name="route" size={15} color={colors.muted} />
              <Text style={s.routeMetaText}>
                {distanceKm != null
                  ? `${t('shopIsAbout')} ${distanceKm < 1
                      ? `${Math.round(distanceKm * 1000)} m`
                      : `${distanceKm.toFixed(1)} km`} ${t('awayWord')}`
                  : t('routeNoPin')}
              </Text>
            </View>
          </Card>
        ) : null}

        {/* ---------------- Live partner position ----------------

            Replaces the generic "a rider is on the way" card with the actual
            answer the moment somebody has taken the job: who they are, where
            they are, and how long. The card below stays for the window
            BEFORE a partner has been assigned, when there is genuinely
            nothing to show but reassurance. */}
        {inFlight && order?.rider_id ? (
          <LivePartnerCard
            riderId={order.rider_id}
            status={status ?? 'ready_for_pickup'}
            destination={
              address?.lat != null && address?.lng != null
                ? { lat: address.lat, lng: address.lng }
                : null
            }
            origin={
              shop?.lat != null && shop?.lng != null
                ? { lat: shop.lat, lng: shop.lng }
                : null
            }
          />
        ) : null}

        {/* ---------------- Rider assignment ---------------- */}
        {inFlight && !order?.rider_id ? (
          <Card style={s.riderCard}>
            {/* A face, not a glyph. The person carrying your food is the one
                part of this screen that is actually a person, and a generic
                outline icon is the point at which an app stops sounding like
                it is run by anybody. */}
            <Image
              source={require('../../../assets/art/rider-avatar.png')}
              style={s.riderAvatar}
              resizeMode="cover"
            />
            <View style={s.riderCopy}>
              <Text style={s.riderTitle}>
                {currentIndex >= 3 ? t('riderOnWayTitle') : t('riderPendingTitle')}
              </Text>
              <Text style={s.riderText}>
                {currentIndex >= 3 ? t('riderOnWay') : t('riderPending')}
              </Text>
            </View>
          </Card>
        ) : null}

        {/* ---------------- Tip ---------------- */}
        {tipSupported && inFlight ? (
          <Card style={s.tipCard}>
            {/* The copy sits ON the artwork rather than beside it. A tip is an
                ask, and an ask lands better over a picture of the person being
                asked for than next to a gift icon. The scene is composed dark
                on its left two-thirds precisely so this text keeps its
                contrast without a scrim. */}
            <ImageBackground
              source={require('../../../assets/art/rider-scene.png')}
              style={s.tipBanner}
              imageStyle={s.tipBannerImage}
            >
              <View style={s.tipBannerCopy}>
                <Text style={s.tipTitle}>{t('tipTitle')}</Text>
                <Text style={s.tipSub}>{t('tipSub')}</Text>
              </View>
            </ImageBackground>

            <View style={s.tipRow}>
              {TIP_OPTIONS.map((amount) => {
                const on = tip === amount;
                return (
                  <TouchableOpacity
                    key={amount}
                    style={[s.tipChip, on && s.tipChipOn]}
                    onPress={() => saveTip(amount)}
                    activeOpacity={0.85}
                  >
                    <Text style={[s.tipChipText, on && s.tipChipTextOn]}>{money(amount)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {tip > 0 ? (
              <Text style={s.tipNote}>
                {t('tipCodNote')} {money(tip)}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {/* ---------------- Delivery instructions ---------------- */}
        {inFlight ? (
          <Card style={s.noteCard}>
            <TouchableOpacity
              style={s.rowHead}
              onPress={() => setInstructionsOpen((v) => !v)}
              activeOpacity={0.8}
            >
              <View style={s.rowIcon}>
                <Icon name="mic" size={19} color={colors.green900} />
              </View>
              <View style={s.rowText}>
                <Text style={s.rowTitle}>{t('noteTitle')}</Text>
                <Text style={s.rowSub} numberOfLines={1}>
                  {instructions.trim() ? instructions.trim() : t('noteSub')}
                </Text>
              </View>
              <Icon
                name={instructionsOpen ? 'chevronDown' : 'chevronRight'}
                size={18}
                color={colors.muted}
              />
            </TouchableOpacity>

            {instructionsOpen ? (
              <View style={s.noteBody}>
                <TextInput
                  style={s.noteInput}
                  value={instructions}
                  onChangeText={setInstructions}
                  placeholder={t('notePlaceholder')}
                  placeholderTextColor={colors.faint}
                  multiline
                  maxLength={140}
                  textAlignVertical="top"
                />
                <TouchableOpacity
                  style={[s.noteSave, savingNote && s.noteSaveBusy]}
                  onPress={saveInstructions}
                  disabled={savingNote}
                  activeOpacity={0.85}
                >
                  <Text style={s.noteSaveText}>
                    {savingNote ? t('pleaseWait') : t('save')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </Card>
        ) : null}

        {/* ---------------- Delivery details ---------------- */}
        <Card style={s.block}>
          <View style={s.blockHead}>
            <Icon name="bike" size={19} color={colors.green900} />
            <Text style={s.blockTitle}>{t('deliveryDetails')}</Text>
          </View>
          <Divider style={s.blockDivider} />

          <View style={s.detailRow}>
            <View style={s.detailIcon}>
              <Icon name="pin" size={17} color={colors.muted} />
            </View>
            <View style={s.detailText}>
              <Text style={s.detailLabel}>
                {address?.label?.trim() || t('deliveringTo')}
              </Text>
              <Text style={s.detailValue}>
                {address?.full_address ?? t('addressMissing')}
              </Text>
              {address?.landmark ? (
                <Text style={s.detailHint}>{address.landmark}</Text>
              ) : null}
            </View>
          </View>

          <View style={s.detailRow}>
            <View style={s.detailIcon}>
              <Icon name="phone" size={17} color={colors.muted} />
            </View>
            <View style={s.detailText}>
              <Text style={s.detailLabel}>{t('yourNumber')}</Text>
              <Text style={s.detailValue}>{phone ?? t('numberMissing')}</Text>
            </View>
          </View>

          <View style={s.detailRow}>
            <View style={s.detailIcon}>
              <Icon name="clock" size={17} color={colors.muted} />
            </View>
            <View style={s.detailText}>
              <Text style={s.detailLabel}>{t('placedAt')}</Text>
              <Text style={s.detailValue}>
                {order?.created_at ? formatDateTime(order.created_at) : '—'}
              </Text>
            </View>
          </View>
        </Card>

        {/* ---------------- Stage timeline ---------------- */}
        {!cancelled ? (
          <Card style={s.stepperCard}>
            {STAGES.map((stage, i) => {
              const done = i < currentIndex;
              const current = i === currentIndex;
              const pending = i > currentIndex;
              const isLast = i === STAGES.length - 1;

              return (
                <View key={stage.key} style={s.stepRow}>
                  <View style={s.stepRail}>
                    <View
                      style={[
                        s.stepNode,
                        done && s.stepNodeDone,
                        current && s.stepNodeCurrent,
                        pending && s.stepNodePending,
                      ]}
                    >
                      <Icon
                        name={done ? 'check' : stage.icon}
                        size={17}
                        color={pending ? colors.faint : current ? colors.onAccent : colors.onDark}
                      />
                    </View>
                    {!isLast ? (
                      <View style={[s.stepLine, i < currentIndex && s.stepLineDone]} />
                    ) : null}
                  </View>

                  <View style={[s.stepText, isLast && s.stepTextLast]}>
                    <Text style={[s.stepTitle, pending && s.stepTitlePending]}>
                      {t(stage.titleKey)}
                    </Text>
                    <Text style={[s.stepSub, pending && s.stepSubPending]}>
                      {t(stage.subKey)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
        ) : null}

        {/* ---------------- Help ---------------- */}
        <Card style={s.block}>
          <TouchableOpacity
            style={s.linkRow}
            onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
            activeOpacity={0.8}
          >
            <View style={s.rowIcon}>
              <Icon name="phone" size={19} color={colors.green900} />
            </View>
            <View style={s.rowText}>
              <Text style={s.rowTitle}>{t('needHelp')}</Text>
              <Text style={s.rowSub}>{t('needHelpSub')}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </TouchableOpacity>

          <Divider style={s.blockDivider} />

          {/* No push infrastructure exists, so this does the honest version of
              "enable notifications": it opens a WhatsApp thread to Kwiko with
              the order number already typed. Works today, on every handset in
              Kovvur, with nothing to install. */}
          <TouchableOpacity style={s.linkRow} onPress={openWhatsApp} activeOpacity={0.8}>
            <View style={s.rowIcon}>
              <Icon name="chat" size={19} color={colors.green900} />
            </View>
            <View style={s.rowText}>
              <Text style={s.rowTitle}>{t('waTitle')}</Text>
              <Text style={s.rowSub}>{t('waSub')}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </TouchableOpacity>
        </Card>

        {/* ---------------- Order summary ---------------- */}
        <Card style={s.block}>
          <View style={s.summaryHead}>
            <View style={s.rowIcon}>
              <Icon name="bag" size={19} color={colors.green900} />
            </View>
            <View style={s.rowText}>
              <Text style={s.rowTitle}>{t('orderSummary')}</Text>
              <Text style={s.rowSub}>
                {t('orderNumber')} #{shortId}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                // No clipboard module is installed, and adding one for this
                // would be a native dependency for a nicety. Showing the id
                // big enough to read out loud is what a phone call needs.
                toast(`#${shortId}`, 'info');
              }}
              hitSlop={slopTo(40)}
            >
              <Icon name="copy" size={18} color={colors.muted} />
            </TouchableOpacity>
          </View>

          {items.length > 0 ? (
            <>
              <View style={s.thumbRow}>
                {items.slice(0, 4).map((item) => (
                  <ImageBackground
                    key={item.id}
                    source={tileForCategory(
                      one(item.products)?.category ?? null,
                      item.product_id ?? item.id
                    )}
                    style={s.thumb}
                    imageStyle={s.thumbImage}
                  >
                    <View style={s.thumbScrim}>
                      <Text style={s.thumbQty}>×{item.quantity}</Text>
                    </View>
                  </ImageBackground>
                ))}
                {items.length > 4 ? (
                  <View style={[s.thumb, s.thumbMore]}>
                    <Text style={s.thumbMoreText}>+{items.length - 4}</Text>
                  </View>
                ) : null}
              </View>

              <TouchableOpacity
                style={s.summaryToggle}
                onPress={() => setSummaryOpen((v) => !v)}
                activeOpacity={0.8}
              >
                <Text style={s.summaryToggleText}>
                  {summaryOpen ? t('hideOrderSummary') : t('viewOrderSummary')}
                </Text>
                <Icon
                  name={summaryOpen ? 'chevronDown' : 'chevronRight'}
                  size={16}
                  color={colors.green900}
                />
              </TouchableOpacity>
            </>
          ) : null}

          {summaryOpen ? (
            <View style={s.summaryBody}>
              {items.map((item) => (
                <View key={item.id} style={s.lineRow}>
                  <Text style={s.lineName} numberOfLines={2}>
                    {item.product_name_snapshot}
                  </Text>
                  <Text style={s.lineQty}>×{item.quantity}</Text>
                  <Text style={s.lineAmount}>{money(item.line_total)}</Text>
                </View>
              ))}
              <Divider style={s.blockDivider} />
              <DetailRow label={t('itemsTotal')} value={money(order?.goods_total ?? 0)} />
              <DetailRow label={t('deliveryFee')} value={money(order?.delivery_fee ?? 0)} />
              {tip > 0 ? <DetailRow label={t('tipLabel')} value={money(tip)} /> : null}
              <Divider />
              <DetailRow
                label={t('toPay')}
                value={money(Number(order?.total_amount ?? 0) + tip)}
                strong
              />
            </View>
          ) : null}
        </Card>

        {/* ---------------- Next order ---------------- */}
        <ProductRail
          title={t('orderAgain')}
          subtitle={t('orderAgainSub')}
          icon="clock"
          products={again}
          loading={suggestLoading}
          onCardPress={(p) => navigation.navigate('ShopCatalogue', { shopId: p.shop_id })}
          style={s.railBlock}
        />

        <ProductRail
          title={t('popularKovvur')}
          subtitle={t('popularKovvurSub')}
          icon="sparkle"
          tone="accent"
          products={popular}
          loading={suggestLoading}
          onCardPress={(p) => navigation.navigate('ShopCatalogue', { shopId: p.shop_id })}
          style={s.railBlock}
        />

        {/* ---------------- Watermark ---------------- */}
        <View style={s.watermark}>
          <Text style={s.watermarkText}>{t('watermarkLine1')}</Text>
          <View style={s.watermarkRow}>
            <Text style={s.watermarkText}>{t('watermarkLine2')}</Text>
            <Icon name="heart" size={26} color={colors.track} style={s.watermarkHeart} />
          </View>
          <View style={s.watermarkRule} />
          <Text style={s.watermarkBrand}>{t('appName')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // ---- header ----
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.headerBg,
    borderBottomWidth: 1, borderBottomColor: colors.goldLine,
    paddingTop: 52, paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl,
  },
  headerCancelled: { backgroundColor: '#7A3428' },
  backBtn: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: colors.onDarkSurface,
    alignItems: 'center', justifyContent: 'center',
  },
  headerText: { flex: 1 },
  // The eyebrow states the stage, the title states the time. The title is the
  // reason the screen gets reopened, so it is set at hero size with the
  // negative tracking that keeps a long line ("Arriving in 14 minutes") from
  // reading loose — and the eyebrow is deliberately small and quiet so the
  // two never compete.
  headerEyebrow: {
    ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Bold',
    color: colors.onDarkMuted, letterSpacing: 0.7, textTransform: 'uppercase',
  },
  headerTitle: { ...typo.hero, fontSize: 24, color: colors.onDark, marginTop: 4 },

  lateBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: colors.lateBg,
    paddingVertical: 9, paddingHorizontal: spacing.lg,
  },
  lateText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.lateFg },
  livePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.goldSoft },
  liveText: { fontSize: 9.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, letterSpacing: 0.5 },

  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },

  // ---- route strip ----
  routeCard: { paddingVertical: spacing.xl },
  routeRow: { flexDirection: 'row', alignItems: 'flex-start' },
  // 78, not 74: the bike puck is 34 wide and is centred on the track's end,
  // so each end column needs at least half of it (17) clear of the 44 well or
  // the puck's ring clips the pin at journey 0 and 1.
  routeEnd: { width: 78, alignItems: 'center', gap: 7 },
  routeWell: {
    width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  routeLabel: { fontSize: 10.5, fontFamily: 'Figtree-Bold', color: colors.body, textAlign: 'center' },
  // The bike sits on the track, so the track owns the vertical centring of
  // the wells (44 / 2 = 22, minus half the 3px line).
  routeTrack: { flex: 1, height: 44, justifyContent: 'center' },
  routeLine: {
    position: 'absolute', left: 0, right: 0, height: 3, borderRadius: 2,
    backgroundColor: colors.track,
  },
  routeLineDone: {
    position: 'absolute', left: 0, height: 3, borderRadius: 2,
    backgroundColor: colors.green900,
  },
  routeBike: {
    position: 'absolute',
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.yellow,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: colors.surface,
  },
  routeMeta: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    marginTop: spacing.lg,
    justifyContent: 'center',
  },
  routeMetaText: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium' },

  // ---- rider ----
  riderCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  riderAvatar: {
    width: 52, height: 52, borderRadius: 26,
    borderWidth: 1.5, borderColor: colors.goldLine,
  },
  riderCopy: { flex: 1, gap: 2 },
  riderTitle: { ...typo.h3, color: colors.ink },
  riderText: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', lineHeight: 18 },

  // ---- tip ----
  tipCard: { gap: spacing.lg, padding: 0, paddingBottom: spacing.lg, overflow: 'hidden' },
  tipBanner: { height: 116, justifyContent: 'flex-end' },
  tipBannerImage: { resizeMode: 'cover' },
  // Two-thirds, so the copy stops well clear of the figure on the right
  // whatever the phone's width does to the image's crop.
  tipBannerCopy: { width: '66%', padding: spacing.lg, gap: 3 },
  tipTitle: { ...typo.h3, color: colors.onDark },
  tipSub: { ...typo.small, color: colors.onDarkMuted, fontFamily: 'Figtree-Medium' },
  // The card lost its own padding so the banner could run edge to edge, so
  // everything below the banner puts it back on itself.
  tipRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg },
  tipChip: {
    flex: 1, minHeight: 44, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  tipChipOn: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  tipChipText: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.body },
  tipChipTextOn: { color: colors.onAccent },
  tipNote: {
    ...typo.small, color: colors.goldSoft, fontFamily: 'Figtree-SemiBold',
    paddingHorizontal: spacing.lg,
  },

  // ---- generic rows ----
  block: {},
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  blockTitle: { ...typo.h3, color: colors.ink },
  blockDivider: { marginVertical: spacing.md },

  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  rowIcon: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  rowText: { flex: 1 },
  rowTitle: { ...typo.bodyStrong, color: colors.ink },
  rowSub: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: 2 },

  // ---- instructions ----
  noteCard: {},
  noteBody: { marginTop: spacing.lg, gap: spacing.md },
  noteInput: {
    minHeight: 78, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md,
    color: colors.ink, fontSize: 14, fontFamily: 'Figtree-Regular',
  },
  noteSave: {
    alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center',
    paddingHorizontal: spacing.xl, borderRadius: radius.md,
    backgroundColor: colors.yellow,
  },
  noteSaveBusy: { backgroundColor: colors.disabledBg },
  noteSaveText: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },

  // ---- delivery details ----
  detailRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  detailIcon: {
    width: 30, height: 30, borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  detailText: { flex: 1 },
  detailLabel: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.muted },
  detailValue: { ...typo.body, color: colors.ink, marginTop: 3, lineHeight: 19 },
  detailHint: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: 2 },

  // ---- stepper ----
  stepperCard: { paddingVertical: spacing.xl },
  stepRow: { flexDirection: 'row', gap: spacing.lg },
  stepRail: { alignItems: 'center', width: 34 },
  stepNode: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
  },
  stepNodeDone: { backgroundColor: colors.greenFill, borderWidth: 1, borderColor: colors.green900 },
  stepNodeCurrent: { backgroundColor: colors.yellow },
  stepNodePending: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.line },
  stepLine: { flex: 1, width: 2, backgroundColor: colors.track, marginVertical: 4 },
  stepLineDone: { backgroundColor: colors.green900 },
  stepText: { flex: 1, paddingBottom: spacing.xl },
  stepTextLast: { paddingBottom: 0 },
  stepTitle: { fontSize: 14.5, fontFamily: 'Figtree-Bold', color: colors.ink },
  stepTitlePending: { color: colors.faint },
  stepSub: { ...typo.small, color: colors.body, marginTop: 3, fontFamily: 'Figtree-Medium', lineHeight: 18 },
  stepSubPending: { color: colors.faint },

  // ---- summary ----
  summaryHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumbRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  thumb: {
    width: 52, height: 52, borderRadius: radius.md, overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  thumbImage: { borderRadius: radius.md },
  thumbScrim: {
    backgroundColor: 'rgba(8,11,9,0.62)',
    paddingVertical: 2, alignItems: 'center',
  },
  thumbQty: { fontSize: 9.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  thumbMore: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  thumbMoreText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.body },
  summaryToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, marginTop: spacing.lg, minHeight: 44,
  },
  summaryToggleText: { fontSize: 12.5, fontFamily: 'Figtree-Bold', color: colors.green900 },
  summaryBody: { marginTop: spacing.sm },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 },
  lineName: { flex: 1, ...typo.body, color: colors.body, lineHeight: 19 },
  lineQty: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Bold' },
  lineAmount: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.ink, minWidth: 62, textAlign: 'right' },

  railBlock: { marginTop: spacing.lg },

  // ---- watermark ----
  // The sign-off Blinkit puts under its tracking page, in Kwiko's words. It
  // is the last thing seen after a successful order, which is exactly where
  // a brand line is worth the room.
  watermark: { marginTop: spacing.xxxl, paddingHorizontal: spacing.sm },
  watermarkRow: { flexDirection: 'row', alignItems: 'center' },
  watermarkText: { fontSize: 27, fontFamily: 'Figtree-ExtraBold', color: colors.track, letterSpacing: -0.5 },
  watermarkHeart: { marginLeft: spacing.md },
  watermarkRule: {
    height: 1, backgroundColor: colors.line,
    marginTop: spacing.xl, marginBottom: spacing.md, opacity: 0.6,
  },
  watermarkBrand: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.faint, letterSpacing: 1 },
});
