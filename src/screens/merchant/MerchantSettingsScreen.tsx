import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useMerchant } from '../../lib/MerchantContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, radius, spacing, type as typo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import {
  Avatar, Button, Card, Chip, Field, ListRow, LoadingView, ScreenHeader,
} from '../../components/ui';
import { Toggle } from '../../components/merchantUi';
import { LocationButton } from '../../components/LocationButton';
import { Coords, formatCoords } from '../../lib/location';
import { Vertical, isVertical } from '../../lib/catalog';
import { TranslationKey } from '../../lib/LanguageContext';

// 24-hour HH:MM. Anchored at both ends so "7:00pm" or "0900" is caught here
// rather than being written to the database and quietly breaking the hours
// customers see.
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

// The verticals a business can trade in. This is the single most
// consequential setting on the screen: it decides which Home tab the shop
// appears under and which category chips its products can be filed in, so it
// is a picker rather than free text.
//
// Typed as a full Record rather than a hand-written array, so adding a
// vertical to catalog.ts fails the typecheck here until it has a label —
// which is how a services provider ended up with no way to say what they do.
const SHOP_TYPE_LABEL: Record<Vertical, TranslationKey> = {
  grocery: 'mShopTypeGrocery',
  meat: 'mShopTypeMeat',
  food: 'mShopTypeFood',
  services: 'mShopTypeServices',
};

const SHOP_TYPES: { key: Vertical; labelKey: TranslationKey }[] =
  (Object.keys(SHOP_TYPE_LABEL) as Vertical[]).map((key) => ({
    key,
    labelKey: SHOP_TYPE_LABEL[key],
  }));

// Categories the app does not sell through yet still have to render on the
// identity line for any shop already registered under one.
const LEGACY_CATEGORY_LABEL: Record<string, string> = {
  medicine: 'Medicine',
  fruit_juice: 'Fruit & Juice',
};

const DELIVERY_MIN = 5;
const DELIVERY_MAX = 120;

export default function MerchantSettingsScreen({ navigation }: any) {
  const { logout } = useAuth();

  const confirmLogout = () => {
    Alert.alert(t('logoutConfirm'), t('logoutConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('menuLogout'), style: 'destructive', onPress: () => logout() },
    ]);
  };
  const { t } = useLanguage();
  const { toast } = useToast();
  const { shopId, shop, loading, refreshShop, setShopOpen } = useMerchant();

  const [name, setName] = useState(shop?.name ?? '');
  const [tagline, setTagline] = useState(shop?.tagline ?? '');
  const [address, setAddress] = useState(shop?.address ?? '');
  const [opensAt, setOpensAt] = useState(shop?.opens_at ?? '07:00');
  const [closesAt, setClosesAt] = useState(shop?.closes_at ?? '22:00');
  const [vertical, setVertical] = useState<Vertical | null>(null);
  const [deliveryMins, setDeliveryMins] = useState('20');
  // Services only. A grocery shop has no three-hour visit window to fill,
  // so the field is not shown to one — see the render below.
  const [slotCapacity, setSlotCapacity] = useState('2');
  const [capacityError, setCapacityError] = useState<string | null>(null);

  // Driven by the picker on this screen, not by the saved shop row, so the
  // capacity field appears the moment an owner switches their shop type to
  // services rather than after a save-and-reload round trip.
  const isServices = vertical === 'services';
  const [coords, setCoords] = useState<Coords | null>(null);
  // Whether the pin was captured on THIS screen. `coords` is seeded once on
  // mount, so writing it back on every save would mean an unrelated edit —
  // fixing a typo in the tagline — silently wiping a pin that was set from
  // another device after this screen loaded.
  const [pinTouched, setPinTouched] = useState(false);

  // Same reason as the customer address form: `onLocated` holds the closure
  // from when the button was pressed, and the fix can arrive twenty seconds
  // later. Reading the state directly there would let a geocoded street
  // silently replace an address the owner typed while waiting.
  const addressRef = useRef(address);
  useEffect(() => { addressRef.current = address; }, [address]);

  const [nameError, setNameError] = useState<string | null>(null);
  const [opensError, setOpensError] = useState<string | null>(null);
  const [closesError, setClosesError] = useState<string | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // useState only runs its initialiser on first render, so if this screen
  // mounts before MerchantProvider has the shop, every field would be stuck
  // empty even once the data arrived. Seed the form the first time a shop
  // actually lands — keyed on its id, so a later refreshShop() (which happens
  // right after a save) never wipes what the owner just typed.
  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (!shop || seededFor.current === shop.id) return;
    seededFor.current = shop.id;
    setName(shop.name ?? '');
    setTagline(shop.tagline ?? '');
    setAddress(shop.address ?? '');
    setOpensAt(shop.opens_at ?? '07:00');
    setClosesAt(shop.closes_at ?? '22:00');
    setDeliveryMins(String(shop.delivery_minutes ?? 20));
    setSlotCapacity(String(shop.slot_capacity ?? 2));
    setCoords(
      shop.lat != null && shop.lng != null
        ? { lat: shop.lat, lng: shop.lng, accuracy: null }
        : null
    );
    // A shop registered under a category the app no longer sells through
    // (medicine, fruit_juice) leaves this null, so saving cannot silently
    // reassign it to groceries behind the owner's back.
    setVertical(isVertical(shop.category) ? shop.category : null);
  }, [shop]);

  if (loading || !shop) return <LoadingView />;

  // The shop's own pin. Same rule as the customer side: the coordinates are
  // always taken, the typed address is only replaced if the owner says so —
  // a shop address is often "Beside the old bus stand", which no geocoder
  // will ever produce and which every local customer understands.
  const onLocated = (next: Coords, resolved: string | null) => {
    setCoords(next);
    setPinTouched(true);
    if (!resolved) return;
    const typed = addressRef.current.trim();
    if (!typed) {
      setAddress(resolved);
      return;
    }
    if (resolved.trim() === typed) return;
    Alert.alert(t('locationReplaceTitle'), t('locationReplaceSub'), [
      { text: t('locationKeepTyped'), style: 'cancel' },
      { text: t('locationReplaceConfirm'), onPress: () => setAddress(resolved) },
    ]);
  };

  const save = async () => {
    const trimmedName = name.trim();
    let bad = false;

    if (!trimmedName) {
      setNameError(t('mShopNameRequired'));
      bad = true;
    }
    if (!TIME_PATTERN.test(opensAt.trim())) {
      setOpensError(t('mInvalidTime'));
      bad = true;
    }
    if (!TIME_PATTERN.test(closesAt.trim())) {
      setClosesError(t('mInvalidTime'));
      bad = true;
    }
    const mins = Number(deliveryMins.trim());
    if (!Number.isInteger(mins) || mins < DELIVERY_MIN || mins > DELIVERY_MAX) {
      setDeliveryError(t('mDeliveryTimeInvalid'));
      bad = true;
    }
    // Bounds match the CHECK constraint in 009_slots.sql, so a bad value is
    // caught here with a readable message instead of coming back as a
    // Postgres constraint violation the owner cannot act on.
    const cap = Number(slotCapacity.trim());
    const capBad = !Number.isInteger(cap) || cap < 1 || cap > 50;
    if (isServices && capBad) {
      setCapacityError(t('mSlotCapacityInvalid'));
      bad = true;
    }
    if (bad) return;

    setSaving(true);
    const { error } = await supabase
      .from('shops')
      .update({
        name: trimmedName,
        tagline: tagline.trim() || null,
        address: address.trim() || null,
        opens_at: opensAt.trim(),
        closes_at: closesAt.trim(),
        delivery_minutes: mins,
        // Only written by a services shop. Sending it from a kirana would
        // overwrite a column that shop has no screen to see or correct.
        ...(isServices ? { slot_capacity: Number(slotCapacity.trim()) } : {}),
        // Written as a pair, and only when this screen actually captured a
        // pin — see `pinTouched`. Half a coordinate is not a location, and a
        // lat with a null lng would slip past any constraint that inspects
        // one column at a time.
        ...(pinTouched && coords ? { lat: coords.lat, lng: coords.lng } : {}),
        // Omitted entirely when the shop sits on a legacy category, rather
        // than written as null — the column is NOT NULL and a null would
        // fail the whole save.
        ...(vertical ? { category: vertical } : {}),
      })
      .eq('id', shopId);
    setSaving(false);

    if (error) {
      console.error('[MerchantSettings] save failed:', error.message);
      toast(t('mShopSaveFailed'), 'error');
      return;
    }

    // Pull the row back so every other merchant tab shows the new name too,
    // instead of keeping the copy they loaded before this edit.
    // Silent: the save already succeeded, and this read only exists to push
    // the new name out to the other tabs. If it fails, the worst case is that
    // they briefly show the old name — whereas letting it set the shell's
    // error state would greet the owner with "couldn't load your shop" when
    // they navigate back from a save that worked.
    await refreshShop({ silent: true });
    toast(t('mShopSaved'), 'success');
  };

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={t('mSettings')}
        subtitle={t('mSettingsEyebrow')}
        onBack={() => navigation.goBack()}
      >
        <View style={s.identity}>
          <Avatar name={shop.name} size={50} tone="yellow" />
          <View style={s.identityText}>
            <Text style={s.shopName} numberOfLines={1}>{shop.name}</Text>
            <Text style={s.shopMeta} numberOfLines={1}>
              {(() => {
                const match = SHOP_TYPES.find((x) => x.key === shop.category);
                return match
                  ? t(match.labelKey)
                  : LEGACY_CATEGORY_LABEL[shop.category] ?? shop.category;
              })()}
              {shop.is_approved ? '' : ' · pending approval'}
            </Text>
          </View>
        </View>
      </ScreenHeader>

      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {/* Open/closed repeated here so the owner can find it in the obvious
            place (settings) as well as on the dashboard where it lives. */}
        <Card style={s.statusCard}>
          <View style={[s.statusIcon, shop.is_open ? s.statusIconOpen : s.statusIconClosed]}>
            <Icon name="power" size={20} color={shop.is_open ? colors.green900 : colors.danger} />
          </View>
          <View style={s.statusText}>
            <Text style={s.statusTitle}>{shop.is_open ? t('mShopOpen') : t('mShopClosed')}</Text>
            <Text style={s.statusSub} numberOfLines={2}>
              {shop.is_open ? t('mShopOpenSub') : t('mShopClosedSub')}
            </Text>
          </View>
          <Toggle value={shop.is_open} onValueChange={setShopOpen} />
        </Card>

        <Text style={s.sectionTitle}>{t('mShopDetails')}</Text>
        <Card>
          <Field
            label={t('mShopNameField')}
            value={name}
            onChangeText={(next) => {
              setName(next);
              if (nameError) setNameError(null);
            }}
            placeholder={t('mShopNameField')}
            maxLength={80}
            error={nameError}
          />
          <Field
            label={`${t('mTaglineField')} · ${t('optional')}`}
            value={tagline}
            onChangeText={setTagline}
            placeholder={t('mTaglineField')}
            hint={t('mTaglineHint')}
            maxLength={80}
            style={s.field}
          />
          <Field
            label={t('mAddressField')}
            value={address}
            onChangeText={setAddress}
            placeholder={t('addressPlaceholder')}
            multiline
            maxLength={200}
            style={s.field}
          />
        </Card>

        {/* The shop's pin. Worth having for the same reason the customer's
            is: a rider or a walk-in customer navigating to the door beats
            either of them navigating to the name of a road. */}
        <Text style={s.sectionTitle}>{t('mShopLocation')}</Text>
        <LocationButton coords={coords} onResolved={onLocated} hintKey="useShopLocationSub" />
        {coords ? (
          <Text style={s.pinCoords}>{formatCoords(coords)}</Text>
        ) : null}

        <Text style={s.sectionTitle}>{t('mShopType')}</Text>
        <Card>
          <View style={s.typeRow}>
            {SHOP_TYPES.map((type) => (
              <Chip
                key={type.key}
                label={t(type.labelKey)}
                active={vertical === type.key}
                onPress={() => {
                  if (vertical === type.key) return;
                  // Always confirm. The legacy case (vertical == null, a shop
                  // still on medicine or fruit_juice) is the one that most
                  // needs it: there is no chip to go back to, so once it is
                  // moved and saved only a SQL edit can restore it.
                  Alert.alert(
                    t('mShopTypeChangeTitle'),
                    vertical == null ? t('mShopTypeLegacySub') : t('mShopTypeChangeSub'),
                    [
                      { text: t('cancel'), style: 'cancel' },
                      { text: t('confirm'), onPress: () => setVertical(type.key) },
                    ]
                  );
                }}
              />
            ))}
          </View>
          <Text style={s.hoursHint}>{t('mShopTypeHint')}</Text>
        </Card>

        <Text style={s.sectionTitle}>{t('mHours')}</Text>
        <Card>
          <View style={s.hoursRow}>
            <Field
              label={t('mOpensAt')}
              value={opensAt}
              onChangeText={(next) => {
                setOpensAt(next);
                if (opensError) setOpensError(null);
              }}
              placeholder="07:00"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={opensError}
              style={s.hourField}
            />
            <Field
              label={t('mClosesAt')}
              value={closesAt}
              onChangeText={(next) => {
                setClosesAt(next);
                if (closesError) setClosesError(null);
              }}
              placeholder="22:00"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={closesError}
              style={s.hourField}
            />
          </View>
          <Text style={s.hoursHint}>{t('mHoursHint')}</Text>

          <Field
            label={t('mDeliveryTime')}
            value={deliveryMins}
            onChangeText={(next) => {
              setDeliveryMins(next.replace(/[^0-9]/g, ''));
              if (deliveryError) setDeliveryError(null);
            }}
            placeholder="20"
            keyboardType="number-pad"
            maxLength={3}
            hint={t('mDeliveryTimeHint')}
            error={deliveryError}
            style={s.field}
          />

          {/* The single most consequential number a service provider sets.
              It is what decides whether the app can sell a fifth cleaning on
              a morning when four is all anybody can do — and until this
              field existed, the answer was always yes. */}
          {isServices ? (
            <Field
              label={t('mSlotCapacity')}
              value={slotCapacity}
              onChangeText={(next) => {
                setSlotCapacity(next.replace(/[^0-9]/g, ''));
                if (capacityError) setCapacityError(null);
              }}
              placeholder="2"
              keyboardType="number-pad"
              maxLength={2}
              hint={t('mSlotCapacityHint')}
              error={capacityError}
              style={s.field}
            />
          ) : null}
        </Card>

        <Button
          label={t('save')}
          variant="dark"
          icon="check"
          loading={saving}
          onPress={save}
          style={s.saveBtn}
        />

        {/* Just an entry point, deliberately no toggles here — every
            category a shop can turn off (cart reminders, offers, restock) is
            a customer concept, not a shop one. The one push a shop gets today
            — "an order has been waiting 2 hours" — is operational, the same
            way the order-status pushes are for customers, so it is not
            something to opt out of either. */}
        <Text style={s.sectionTitle}>{t('sectionNotifications')}</Text>
        <Card style={s.group}>
          <ListRow
            icon="bell"
            label={t('menuNotifications')}
            onPress={() => navigation.navigate('Notifications', { ownerType: 'merchant', ownerId: shopId })}
            last
          />
        </Card>

        <Text style={s.sectionTitle}>{t('sectionAccount')}</Text>
        <Card style={s.group}>
          <ListRow
            icon="phone"
            label={t('mPhoneField')}
            value={shop.owner_phone ?? '—'}
          />
          <ListRow
            icon="tag"
            label={t('mCommissionLabel')}
            value={`${shop.commission_rate ?? 0}%`}
          />
          <ListRow
            icon="clipboard"
            label={t('mShopIdLabel')}
            value={shopId.slice(0, 8).toUpperCase()}
          />
          <ListRow
            icon="shield"
            label={t('termsTitle')}
            onPress={() => navigation.getParent()?.navigate('Legal', { role: 'merchant' })}
          />
          {/* This row used to point at RoleSelect — the dev-only screen whose
              free-text shop-id box was a public door into any shop in town.
              That screen is gone, and so is the question it answered: a shop
              is now tied to a verified phone number, so "leave this shop"
              means signing out, and getting back in means proving the number
              again. Nothing to reset, nothing to navigate to: clearing the
              session makes App.tsx render the login tree by itself. */}
          <ListRow
            icon="power"
            label={t('menuLogout')}
            tone="danger"
            onPress={confirmLogout}
            last
          />
        </Card>

        <Text style={s.phoneHint}>{t('mCommissionHint')}</Text>
        <Text style={s.phoneHint}>{t('mPhoneHint')}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl },

  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  identityText: { flex: 1 },
  shopName: { fontSize: 16, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  shopMeta: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 2 },

  statusCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  statusIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center',
  },
  statusIconOpen: { backgroundColor: colors.green100 },
  statusIconClosed: { backgroundColor: colors.dangerBg },
  statusText: { flex: 1 },
  statusTitle: { ...typo.h3, color: colors.ink },
  statusSub: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium', lineHeight: 16 },

  sectionTitle: {
    ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Regular', color: colors.muted,
    marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  field: { marginTop: spacing.lg },

  hoursRow: { flexDirection: 'row', gap: spacing.md },
  hourField: { flex: 1 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hoursHint: { fontSize: 11, color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: spacing.md, lineHeight: 15 },

  pinCoords: {
    fontSize: 11, fontFamily: 'Figtree-Bold', color: colors.muted,
    marginTop: spacing.sm, marginLeft: spacing.xs,
  },
  saveBtn: { marginTop: spacing.xl },
  group: { paddingVertical: 2 },

  phoneHint: {
    fontSize: 11, color: colors.faint, textAlign: 'center',
    marginTop: spacing.md, fontFamily: 'Figtree-Medium', lineHeight: 15,
  },
});
