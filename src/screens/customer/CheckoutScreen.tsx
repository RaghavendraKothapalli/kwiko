import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useCart } from '../../lib/CartContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { colors, radius, spacing, type as typo, shadow, money } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Button, Card, DarkStatusBar, DetailRow, Divider, EmptyState, LoadingView } from '../../components/ui';
import { LocationButton } from '../../components/LocationButton';
import { ServiceSlotPicker } from '../../components/ServiceSlotPicker';
import {
  describeSlot, fetchSlotCapacity, fetchSlotLoad, slotState, slotForHour,
} from '../../lib/slots';
import { isBookable } from '../../lib/catalog';
import { DELIVERY_FEE } from '../../lib/config';
import { Coords } from '../../lib/location';

export default function CheckoutScreen({ navigation }: any) {
  const { items, shopId, total, clearCart } = useCart();
  const { t } = useLanguage();
  const { customerId } = useAuth();

  // A cart is single-shop and a shop sits in exactly one vertical, so a cart
  // is either all goods or all services — never a mix. That is what lets this
  // be one flag for the whole screen rather than a per-line decision.
  const isServiceOrder = items.some((i) => isBookable(i.product.category));
  const [scheduledFor, setScheduledFor] = useState<Date | null>(null);

  // Nobody delivers a bathroom clean. Charging the goods delivery fee on a
  // service would be a second, unexplained ₹20 on top of a price that already
  // includes the visit — and the bill row is hidden below rather than shown
  // as ₹0, because a zero line invites the question it is trying to avoid.
  const deliveryFee = isServiceOrder ? 0 : DELIVERY_FEE;

  const [addressId, setAddressId] = useState<string | null>(null);
  const [addressText, setAddressText] = useState('');
  const [landmark, setLandmark] = useState('');
  const [editingAddress, setEditingAddress] = useState(true);
  const [loadingContext, setLoadingContext] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  // `coords` is seeded from the saved address, so its mere presence does not
  // mean this screen captured anything. Only a fresh capture may write back
  // over the address row's stored pin and its timestamp.
  const [pinCaptured, setPinCaptured] = useState(false);
  const [lookupFailed, setLookupFailed] = useState(false);
  // The address text the current pin was taken FOR. A pin describes a
  // building, not a customer, so the moment the address line stops matching
  // this, the pin stops meaning anything.
  //
  // Deriving validity from a remembered string rather than clearing `coords`
  // on edit is what makes it reversible. Clearing on every keystroke meant
  // typing one character and deleting it wrote the customer's saved pin away
  // as null — irrecoverably, since nothing on this screen can restore it.
  const [pinAddressText, setPinAddressText] = useState('');
  const loadedHadPin = useRef(false);

  // `onLocated` runs up to twenty seconds after the button was pressed (a 12s
  // ceiling on the fix, then 8s on the geocode), and the callback executing is
  // the one captured at press time — later renders cannot reach into a call
  // already in flight. Reading `addressText` directly from that closure gives
  // its value from twenty seconds ago, which breaks the one rule this screen
  // has: never overwrite what the customer typed. Tapping the button and then
  // typing while it spins is the DESIGNED flow, so the stale value said the
  // field was empty and the geocoded street replaced their text with no
  // warning. The ref is what the callback reads instead.
  const addressTextRef = useRef(addressText);
  useEffect(() => { addressTextRef.current = addressText; }, [addressText]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('titleCheckout') });
  }, [navigation, t]);

  // Resolve where the order goes, for whoever loginAs() resolved on the
  // login/skip-login screen (see AuthContext — it's the source of truth for
  // "who is ordering", not a Supabase Auth session, until real OTP ships).
  // limit(1) rather than maybeSingle(): maybeSingle ERRORS when more than one
  // row matches, and two rows flagged default is reachable (setting a default
  // is a promote-then-demote pair of writes, not one atomic one).
  const fetchDefaultAddress = useCallback(async () => {
    if (!customerId) return { ok: true as const, row: null };
    const { data, error } = await supabase
      .from('addresses')
      .select('id, full_address, landmark, lat, lng, geo_accuracy_m')
      .eq('customer_id', customerId)
      .eq('is_default', true)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('[Checkout] address lookup failed:', error.message);
      return { ok: false as const, row: null };
    }
    return { ok: true as const, row: data?.[0] ?? null };
  }, [customerId]);

  useEffect(() => {
    (async () => {
      if (!customerId) {
        setLoadingContext(false);
        return;
      }

      const result = await fetchDefaultAddress();
      // A FAILED lookup is not the same as "this customer has no address", and
      // treating them the same is how a saved address silently disappears
      // behind a blank form — which the customer then refills, and Place order
      // inserts a SECOND default row for. The failure is now remembered, shown,
      // and re-checked before anything is inserted.
      setLookupFailed(!result.ok);

      const address = result.row;
      if (address?.id) {
        setAddressId(address.id);
        setAddressText(address.full_address ?? '');
        setLandmark(address.landmark ?? '');
        setEditingAddress(false);
        if (address.lat != null && address.lng != null) {
          loadedHadPin.current = true;
          setCoords({
            lat: address.lat,
            lng: address.lng,
            accuracy: address.geo_accuracy_m ?? null,
          });
          // The saved pin belongs to the saved address line.
          setPinAddressText((address.full_address ?? '').trim());
        }
      }
      setLoadingContext(false);
    })();
  }, [customerId, fetchDefaultAddress]);

  // Same rule as the address form: the pin is always taken, the typed address
  // is never overwritten without being asked. Someone who has written "Flat 3,
  // above the medical shop" knows their door better than the geocoder does.
  //
  // Whichever address text the pin ends up describing is recorded alongside
  // it — including down the "keep what I typed" branch, where the pin was
  // taken while that text was on screen and so genuinely does describe it.
  const onLocated = (next: Coords, address: string | null) => {
    setCoords(next);
    setPinCaptured(true);

    const typed = addressTextRef.current.trim();
    if (!address) {
      setPinAddressText(typed);
      return;
    }
    if (!typed) {
      setAddressText(address);
      setPinAddressText(address.trim());
      setEditingAddress(true);
      return;
    }
    if (address.trim() === typed) {
      setPinAddressText(typed);
      return;
    }

    setPinAddressText(typed);
    Alert.alert(t('locationReplaceTitle'), t('locationReplaceSub'), [
      { text: t('locationKeepTyped'), style: 'cancel' },
      {
        text: t('locationReplaceConfirm'),
        onPress: () => {
          setAddressText(address);
          setPinAddressText(address.trim());
          setEditingAddress(true);
        },
      },
    ]);
  };

  // The pin counts while the address line still describes the same place it
  // was taken for. Deliberately NOT exact equality: someone who appends
  // ", opposite the water tank" to help the rider has not moved the building,
  // and under a strict comparison that edit silently deleted a pin they had
  // walked out to the street to capture. Containment either way keeps the pin
  // through an addition or a trim, and drops it when the address is genuinely
  // replaced by a different one.
  const pinValid = (() => {
    if (!coords) return false;
    const now = addressText.trim().toLowerCase();
    const pinned = pinAddressText.trim().toLowerCase();
    if (!now || !pinned) return false;
    if (now === pinned) return true;

    // Anchored, with a length floor — NOT a bare `includes` either way round.
    // Unanchored containment was worse than the exact match it replaced: a
    // pin saved for "Main Road" survived a retype to "Beside SBI, Main Road,
    // Nidadavolu", a different building in a town 12km away, and the merchant
    // then got a Navigate button pointing confidently at the wrong place. A
    // wrong pin is more damaging than no pin, because Navigate is the thing
    // the rider trusts over the typed line. The floor also stops the flicker
    // where a half-typed "a" or "ur" happens to sit inside the old address.
    //
    // The trade is deliberately one-sided: an addition or a trim at either
    // end keeps the pin, and anything else drops it. Dropping costs one more
    // tap on the location button; keeping wrongly costs a failed delivery.
    if (Math.min(now.length, pinned.length) < 12) return false;
    return (
      now.startsWith(pinned) || now.endsWith(pinned) ||
      pinned.startsWith(now) || pinned.endsWith(now)
    );
  })();

  const placeOrder = async () => {
    if (!shopId || items.length === 0 || !customerId) return;

    if (!addressText.trim()) {
      Alert.alert(t('deliveryAddress'), t('addressRequired'));
      return;
    }

    setPlacing(true);

    // 0. A booking is re-checked against the clock and the provider's diary
    //    at the moment of writing, not at the moment of picking.
    //
    //    ServiceSlotPicker reads both once when it mounts and then holds
    //    still, which is right for a control somebody is tapping — but a
    //    checkout screen can sit open on a kitchen counter for an hour. Two
    //    things can have happened in that hour: the slot can have slid inside
    //    the two-hour lead time, and somebody else can have taken the last
    //    place in it. Neither is rare, and both produce the same failure —
    //    a provider who finds out on the day — so both are caught here.
    //
    //    This is the check the old comment in ServiceSlotPicker claimed was
    //    already happening. It was not.
    if (isServiceOrder) {
      if (!scheduledFor) {
        setPlacing(false);
        Alert.alert(t('slotChosen'), t('slotRequired'));
        return;
      }
      const slot = slotForHour(scheduledFor.getHours());
      if (slot) {
        const [cap, tally] = await Promise.all([
          fetchSlotCapacity(shopId),
          fetchSlotLoad({ shopId, from: scheduledFor, days: 1 }),
        ]);
        const state = slotState({
          day: scheduledFor,
          slot,
          now: new Date(),
          load: tally,
          capacity: cap,
        });
        if (state !== 'open') {
          setPlacing(false);
          setScheduledFor(null);
          Alert.alert(
            t('slotGoneTitle'),
            state === 'full' ? t('slotGoneFull') : t('slotGoneSoon')
          );
          return;
        }
      }
    }

    // 1. Make sure we have an address row to point the order at.
    let resolvedAddressId = addressId;

    // If the lookup failed when this screen opened, we do NOT know whether
    // this customer already has a default address — and guessing "no" inserts
    // a duplicate default on every order from then on. Check once more before
    // writing anything, and refuse rather than duplicate if it still fails.
    if (!resolvedAddressId && lookupFailed) {
      const retry = await fetchDefaultAddress();
      if (!retry.ok) {
        setPlacing(false);
        Alert.alert(t('orderFailed'), t('loadFailedSub'));
        return;
      }
      setLookupFailed(false);

      if (retry.row?.id) {
        // A saved address the customer never got to see, because the first
        // lookup failed and left them a blank form. Adopting its id and
        // carrying on would UPDATE that row with whatever they typed into the
        // blank form — overwriting a real address, its landmark and its pin
        // with a hurried retype. Show them what was actually saved and let
        // them decide instead of writing over it.
        setAddressId(retry.row.id);
        setAddressText(retry.row.full_address ?? '');
        setLandmark(retry.row.landmark ?? '');
        setEditingAddress(false);
        if (retry.row.lat != null && retry.row.lng != null) {
          loadedHadPin.current = true;
          setCoords({
            lat: retry.row.lat,
            lng: retry.row.lng,
            accuracy: retry.row.geo_accuracy_m ?? null,
          });
          setPinAddressText((retry.row.full_address ?? '').trim());
        }
        setPinCaptured(false);
        setPlacing(false);
        Alert.alert(t('addressFoundTitle'), t('addressFoundSub'));
        return;
      }
    }

    // Three cases, keyed on `pinValid` — the pin still describing the address
    // being saved — rather than on `coords` merely existing:
    //  - captured here and still matching → store it;
    //  - the row HAD a pin and it no longer matches the edited address →
    //    clear it, or the row keeps coordinates for a different building;
    //  - nothing about the location changed → leave the row's pin, its
    //    provenance and its timestamp exactly as they were.
    const geoFields = pinValid && pinCaptured
      ? {
          lat: (coords as Coords).lat,
          lng: (coords as Coords).lng,
          geo_accuracy_m: (coords as Coords).accuracy,
          geo_source: 'gps',
          geo_updated_at: new Date().toISOString(),
        }
      : !pinValid && loadedHadPin.current
        ? {
            lat: null,
            lng: null,
            geo_accuracy_m: null,
            geo_source: null,
            geo_updated_at: null,
          }
        : {};

    if (resolvedAddressId) {
      // The customer may have retyped the address on this screen. Without this
      // write the edit only ever existed in local state: the order would be
      // created against the OLD address row, so the screen showed the new
      // address while the delivery went to the previous one.
      const { error: updateError } = await supabase
        .from('addresses')
        .update({
          full_address: addressText.trim(),
          landmark: landmark.trim() || null,
          ...geoFields,
        })
        .eq('id', resolvedAddressId);

      if (updateError) {
        setPlacing(false);
        Alert.alert(t('orderFailed'), updateError.message);
        return;
      }
    } else {
      const { data: newAddress, error: addressError } = await supabase
        .from('addresses')
        .insert({
          customer_id: customerId,
          label: 'Home',
          full_address: addressText.trim(),
          landmark: landmark.trim() || null,
          is_default: true,
          ...geoFields,
        })
        .select('id')
        .single();

      if (addressError || !newAddress) {
        setPlacing(false);
        Alert.alert(t('orderFailed'), addressError?.message ?? '');
        return;
      }
      resolvedAddressId = newAddress.id;
      setAddressId(newAddress.id);
    }

    // 2. Snapshot the shop's commission rate onto the order, so historic
    //    orders keep their original rate even if the shop's rate changes.
    const { data: shop } = await supabase
      .from('shops')
      .select('commission_rate')
      .eq('id', shopId)
      .maybeSingle();
    const commissionRate = shop?.commission_rate ?? 8;
    const commissionAmount = +(total * (commissionRate / 100)).toFixed(2);

    // 3. Create the order. COD only in V1 — UPI/Razorpay slots into the same
    //    payment_method column later with no schema change.
    const { data: order, error } = await supabase
      .from('orders')
      .insert({
        customer_id: customerId,
        shop_id: shopId,
        address_id: resolvedAddressId,
        payment_method: 'cod',
        goods_total: total,
        delivery_fee: deliveryFee,
        commission_rate_snapshot: commissionRate,
        commission_amount: commissionAmount,
        total_amount: total + deliveryFee,
        status: 'placed',
        // Null for everything that is delivered rather than booked, which is
        // how the merchant screens and the tracking header tell the two apart
        // without needing the product rows joined.
        scheduled_for: scheduledFor ? scheduledFor.toISOString() : null,
        // Snapshotted for exactly the reason the product names are: the
        // address row stays editable after the order is placed, and an order
        // already on its way must not change destination underneath the shop.
        delivery_lat: pinValid ? (coords as Coords).lat : null,
        delivery_lng: pinValid ? (coords as Coords).lng : null,
      })
      .select('id')
      .single();

    if (error || !order) {
      setPlacing(false);
      Alert.alert(t('orderFailed'), error?.message ?? '');
      return;
    }

    // 4. Line items — names are snapshotted so an edited/deleted product
    //    never rewrites what the customer actually ordered.
    //
    //    This write was unchecked, and it is the most dangerous place in the
    //    app to skip an error check. The order row already exists, so a
    //    failure here leaves the shop an order with a total, a commission and
    //    NO items — unfulfillable — while the customer is shown the tracking
    //    screen and their cart is emptied. The cart lives in memory only, so
    //    at that point there is no record anywhere of what they wanted.
    //
    //    On failure the order row is rolled back by hand and the cart is left
    //    untouched, so the customer can simply tap Place order again.
    const { error: itemsError } = await supabase.from('order_items').insert(
      items.map((i) => ({
        order_id: order.id,
        product_id: i.product.id,
        product_name_snapshot: i.product.name,
        quantity: i.quantity,
        unit_price: i.product.price,
        line_total: i.product.price * i.quantity,
      }))
    );

    if (itemsError) {
      console.error('[Checkout] order items failed:', itemsError.message);
      // Best effort. The order has no children yet, so nothing blocks this;
      // if the delete also fails the shop sees an empty order, which is why
      // the customer is told plainly rather than sent to a tracking screen.
      const { error: rollbackError } = await supabase
        .from('orders')
        .delete()
        .eq('id', order.id);
      if (rollbackError) {
        console.error('[Checkout] order rollback failed:', rollbackError.message);
      }
      setPlacing(false);
      Alert.alert(t('orderFailed'), t('loadFailedSub'));
      return;
    }

    // 5. First status entry. Unlike the items, this one is not worth failing
    //    the order over — the order's own `status` column is the source of
    //    truth and this table only enriches the tracking timeline — but it is
    //    logged rather than swallowed.
    const { error: historyError } = await supabase.from('order_status_history').insert({
      order_id: order.id,
      status: 'placed',
      changed_by: 'system',
    });
    if (historyError) {
      console.error('[Checkout] status history failed:', historyError.message);
    }

    setPlacing(false);
    clearCart();
    navigation.replace('OrderTracking', { orderId: order.id });
  };

  if (loadingContext) return <LoadingView />;

  if (items.length === 0) {
    return (
      <View style={s.container}>
        <EmptyState
          icon="bag"
          title={t('emptyCart')}
          subtitle={t('emptyCartSub')}
          actionLabel={t('browseShops')}
          onAction={() => navigation.navigate('ShopList', { vertical: 'grocery' })}
        />
      </View>
    );
  }

  const grandTotal = total + deliveryFee;
  // A service order without a slot is not an order — it is a request with no
  // time attached, which the provider cannot act on and the customer cannot
  // plan around. So the button stays off until a window is picked, rather
  // than letting it through and chasing the customer for a time afterwards.
  const canOrder = !!customerId && !!addressText.trim() && (!isServiceOrder || scheduledFor != null);

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <DarkStatusBar />
      <ScrollView
        style={s.container}
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* -------- Order summary -------- */}
        <Text style={s.sectionTitle}>{t('orderSummary')}</Text>
        <Card>
          {items.map((i, index) => (
            <View key={i.product.id}>
              {index > 0 ? <Divider style={s.itemDivider} /> : null}
              <View style={s.itemRow}>
                <View style={s.qtyChip}>
                  <Text style={s.qtyChipText}>{i.quantity}</Text>
                </View>
                <View style={s.itemInfo}>
                  <Text style={s.itemName} numberOfLines={2}>{i.product.name}</Text>
                  <Text style={s.itemUnit}>
                    {money(i.product.price)} / {i.product.unit}
                  </Text>
                </View>
                <Text style={s.itemTotal}>{money(i.product.price * i.quantity)}</Text>
              </View>
            </View>
          ))}
        </Card>

        {/* -------- Delivery address -------- */}
        <Text style={s.sectionTitle}>{t('deliveryAddress')}</Text>
        {!customerId ? (
          <Card style={s.noticeCard}>
            <Icon name="info" size={21} color={colors.warn} />
            <View style={s.noticeText}>
              <Text style={s.noticeTitle}>{t('loginRequired')}</Text>
              <Text style={s.noticeSub}>{t('loginRequiredSub')}</Text>
            </View>
          </Card>
        ) : (
          <>
            {/* Above the address, not below it: for most people one tap here
                replaces the typing entirely, and it is also the only way an
                order carries a pin the shop can navigate to. */}
            {/* A lookup that failed is said out loud. Silently showing a blank
                form is how a saved address appears to have vanished. */}
            {lookupFailed ? (
              <Card style={s.noticeCard}>
                <Icon name="alert" size={21} color={colors.warn} />
                <View style={s.noticeText}>
                  <Text style={s.noticeTitle}>{t('loadFailed')}</Text>
                  <Text style={s.noticeSub}>{t('loadFailedSub')}</Text>
                </View>
              </Card>
            ) : null}

            {/* `pinValid`, not `coords`: while the typed address no longer
                matches the one the pin was taken for, the button honestly
                reads as un-pinned — and goes back to "pinned" if the original
                text is typed back, because nothing was discarded. */}
            <LocationButton
              coords={pinValid ? coords : null}
              onResolved={onLocated}
              style={s.locateBtn}
            />

            {editingAddress ? (
              <Card>
                <TextInput
                  style={s.addressInput}
                  placeholder={t('addressPlaceholder')}
                  placeholderTextColor={colors.faint}
                  value={addressText}
                  onChangeText={setAddressText}
                  multiline
                />
                <Divider />
                <TextInput
                  style={s.landmarkInput}
                  placeholder={t('landmarkPlaceholder')}
                  placeholderTextColor={colors.faint}
                  value={landmark}
                  onChangeText={setLandmark}
                />
              </Card>
            ) : (
              <Card style={s.savedAddress}>
                <Icon name={pinValid ? 'locate' : 'pin'} size={21} color={colors.green900} />
                <View style={s.savedAddressText}>
                  <Text style={s.addressLine}>{addressText}</Text>
                  {landmark ? <Text style={s.landmarkLine}>{landmark}</Text> : null}
                </View>
                <TouchableOpacity onPress={() => setEditingAddress(true)} hitSlop={s.hitSlop}>
                  <Text style={s.editLink}>{t('editAddress')}</Text>
                </TouchableOpacity>
              </Card>
            )}
          </>
        )}

        {/* -------- Payment -------- */}
        {/* -------- When (services only) --------
            Sits directly after the address on purpose: "where" and "when" are
            one thought for a customer booking a visit, and separating them
            with the payment block would make the slot read as an optional
            extra rather than as half the booking. */}
        {isServiceOrder ? (
          <>
            <Text style={s.sectionTitle}>{t('slotTitle')}</Text>
            <Card>
              <Text style={s.slotSub}>{t('slotSub')}</Text>
              <View style={s.slotSpacer} />
              <ServiceSlotPicker shopId={shopId} value={scheduledFor} onChange={setScheduledFor} />
            </Card>
          </>
        ) : null}

        <Text style={s.sectionTitle}>{t('paymentMethod')}</Text>
        <Card style={s.paymentCard}>
          <View style={s.paymentIcon}>
            <Icon name="wallet" size={23} color={colors.green900} />
          </View>
          <View style={s.paymentText}>
            <Text style={s.paymentTitle}>{t('cod')}</Text>
            <Text style={s.paymentSub}>{t('codNote')}</Text>
          </View>
          <Icon name="checkCircle" size={23} color={colors.green900} />
        </Card>

        {/* -------- Bill -------- */}
        <Text style={s.sectionTitle}>{t('billDetails')}</Text>
        <Card>
          <DetailRow label={t('itemsTotal')} value={money(total)} />
          {isServiceOrder ? (
            scheduledFor ? <DetailRow label={t('slotChosen')} value={describeSlot(scheduledFor, t)} /> : null
          ) : (
            <DetailRow label={t('deliveryFee')} value={money(deliveryFee)} />
          )}
          <Divider />
          <DetailRow label={t('toPay')} value={money(grandTotal)} strong />
        </Card>
      </ScrollView>

      {/* -------- Sticky action bar -------- */}
      <View style={s.bar}>
        <View>
          <Text style={s.barLabel}>{t('toPay')}</Text>
          <Text style={s.barTotal}>{money(grandTotal)}</Text>
        </View>
        <Button
          label={placing ? t('placingOrder') : t('placeOrder')}
          onPress={placeOrder}
          loading={placing}
          disabled={!canOrder}
          fullWidth={false}
          style={s.barBtn}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxl },

  sectionTitle: { ...typo.h3, color: colors.ink, marginTop: spacing.xl, marginBottom: spacing.md },
  slotSub: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium' },
  slotSpacer: { height: spacing.md },

  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  itemDivider: { marginVertical: spacing.md },
  qtyChip: {
    minWidth: 28, height: 28, borderRadius: radius.sm, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
  },
  qtyChipText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.ink, lineHeight: 19 },
  itemUnit: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  itemTotal: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },

  noticeCard: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.warnBg, borderColor: colors.warnBg },
  noticeText: { flex: 1 },
  noticeTitle: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.warn },
  noticeSub: { fontSize: 12.5, color: colors.warn, marginTop: 3, lineHeight: 18, fontFamily: 'Figtree-Medium' },

  addressInput: { fontSize: 14, fontFamily: 'Figtree-Regular', color: colors.ink, minHeight: 44, padding: 0, textAlignVertical: 'top' },
  landmarkInput: { fontSize: 14, fontFamily: 'Figtree-Regular', color: colors.ink, padding: 0 },

  locateBtn: { marginBottom: spacing.md },
  savedAddress: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  savedAddressText: { flex: 1 },
  addressLine: { fontSize: 14, fontFamily: 'Figtree-SemiBold', color: colors.ink, lineHeight: 20 },
  landmarkLine: { ...typo.small, color: colors.muted, marginTop: 3, fontFamily: 'Figtree-Medium' },
  editLink: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  hitSlop: { top: 10, bottom: 10, left: 10, right: 10 },

  paymentCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  paymentIcon: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  paymentText: { flex: 1 },
  paymentTitle: { fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.ink },
  paymentSub: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },

  bar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line,
    paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: 26, ...shadow.bar,
  },
  barLabel: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-SemiBold' },
  barTotal: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.ink, marginTop: 1 },
  barBtn: { paddingHorizontal: spacing.xxl },
});
