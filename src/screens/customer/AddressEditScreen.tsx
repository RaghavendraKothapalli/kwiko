import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, Alert,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, radius, spacing, type as typo, slopTo } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';
import { Button, Card, Field, ScreenHeader } from '../../components/ui';
// Toggle lives in merchantUi because that is where it was first needed; it is
// a plain brand-coloured switch with nothing merchant-specific about it.
import { Toggle } from '../../components/merchantUi';
import { LocationButton } from '../../components/LocationButton';
import { Coords, formatCoords } from '../../lib/location';
import { Address } from '../../lib/types';

// Preset labels cover almost every real address; "Other" leaves the field
// free so nobody is forced into a box that doesn't fit them.
const PRESETS: { key: string; labelKey: TranslationKey; icon: IconName }[] = [
  { key: 'home', labelKey: 'labelHome', icon: 'navHome' },
  { key: 'work', labelKey: 'labelWork', icon: 'bag' },
  { key: 'other', labelKey: 'labelOther', icon: 'pin' },
];

export default function AddressEditScreen({ route, navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { customerId } = useAuth();

  const existing: Address | undefined = route?.params?.address;

  const [label, setLabel] = useState(existing?.label ?? '');
  const [fullAddress, setFullAddress] = useState(existing?.full_address ?? '');
  const [landmark, setLandmark] = useState(existing?.landmark ?? '');
  const [isDefault, setIsDefault] = useState(existing?.is_default ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The GPS pin. Seeded from the saved row so re-opening an address shows the
  // pin it already has rather than inviting the customer to capture it again.
  const [coords, setCoords] = useState<Coords | null>(
    existing?.lat != null && existing?.lng != null
      ? { lat: existing.lat, lng: existing.lng, accuracy: existing.geo_accuracy_m ?? null }
      : null
  );
  // Whether the pin was TOUCHED on this screen — captured or cleared. Without
  // this, every save rewrote geo_source and geo_updated_at from the seeded
  // values, so opening an address to fix a typo in the landmark restamped a
  // two-year-old hand-entered pin as a device capture made moments ago. The
  // migration keeps provenance null on purpose so it is never guessed at; that
  // only holds if this screen leaves an untouched pin completely alone.
  const [pinTouched, setPinTouched] = useState(false);

  // Read by `onLocated` instead of the state variable. That callback fires up
  // to twenty seconds after the button was pressed and holds the closure from
  // press time, so the state it captured is that old — and this form puts the
  // location button ABOVE the fields precisely because tapping it before
  // typing is the intended flow. Without the ref, someone who taps and then
  // starts typing has their text replaced by a geocoded street with no Alert,
  // because the stale value said the field was still empty.
  const fullAddressRef = useRef(fullAddress);
  useEffect(() => { fullAddressRef.current = fullAddress; }, [fullAddress]);

  // Two separate things arrive from one tap: the pin, which is always kept,
  // and a geocoded address line, which is only allowed to overwrite something
  // the customer typed if they say so. Silently replacing "Flat 3, above the
  // medical shop" with a street the geocoder guessed is the fastest way to
  // send an order to the wrong door.
  const onLocated = (next: Coords, address: string | null) => {
    setCoords(next);
    setPinTouched(true);

    if (!address) return;
    const typed = fullAddressRef.current.trim();
    if (!typed) {
      setFullAddress(address);
      if (error) setError(null);
      return;
    }
    if (address.trim() === typed) return;

    Alert.alert(t('locationReplaceTitle'), t('locationReplaceSub'), [
      { text: t('locationKeepTyped'), style: 'cancel' },
      {
        text: t('locationReplaceConfirm'),
        onPress: () => {
          setFullAddress(address);
          if (error) setError(null);
        },
      },
    ]);
  };

  const clearPin = () => {
    setCoords(null);
    setPinTouched(true);
    toast(t('locationCleared'), 'info');
  };

  const save = async () => {
    const address = fullAddress.trim();
    if (!address) {
      setError(t('addressRequired'));
      return;
    }
    if (!customerId) {
      toast(t('loginRequired'), 'error');
      return;
    }

    setError(null);
    setSaving(true);

    // Read the customer's other addresses first. This answers two questions
    // in one round trip: whether this is their FIRST address (which then has
    // to be the default, or checkout finds none and inserts a duplicate on
    // every order), and who can inherit the flag if this one gives it up.
    const { data: siblingRows, error: siblingError } = await supabase
      .from('addresses')
      .select('id, is_default, created_at')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false });

    if (siblingError) {
      console.error('[AddressEdit] sibling lookup failed:', siblingError.message);
    }
    const others = (siblingRows ?? []).filter((row) => row.id !== existing?.id);
    const lookupOk = !siblingError;

    // Refuse rather than guess. Inserting a NEW address without knowing what
    // else exists is the last version of the hole the rest of this block
    // guards: with the lookup failed there is no way to tell "their first
    // address, which must be the default" from "one of several, which must
    // not be" — and guessing wrong either way ends with the customer having
    // no default at all, which makes checkout create a fresh address row on
    // every single order from then on. An edit is safe to continue with,
    // because the row already exists and clause 4 preserves its flag.
    if (!lookupOk && !existing) {
      setSaving(false);
      toast(t('addressCheckFailed'), 'error');
      return;
    }
    const anyOtherDefault = others.some((row) => row.is_default);
    // This address is the only one there is, so it has to hold the flag —
    // there is nobody to hand it to.
    const isOnly = lookupOk && others.length === 0;

    // Three separate reasons to end up as the default, and getting this
    // expression wrong has bitten twice:
    //
    //  - `others.length === 0` alone forced the flag on whenever the lookup
    //    failed, and also wrongly claimed it for a second address.
    //  - `!anyOtherDefault` alone made the toggle impossible to switch OFF:
    //    when the row being edited IS the default, no OTHER row holds the
    //    flag, so the condition was true by construction and handed it
    //    straight back. The hand-it-to-an-heir branch below became dead code.
    //
    // So the repair case — nothing anywhere is the default, which is how a
    // customer ends up with a duplicate address per order — is scoped with
    // `!existing?.is_default`, and the lone-address case is handled on its
    // own. On a FAILED lookup nothing can be inspected, so neither of those
    // may fire and the customer's own choice stands.
    const wantDefault =
      isDefault ||
      isOnly ||
      (lookupOk && !anyOtherDefault && !existing?.is_default) ||
      // On a failed lookup a row that is CURRENTLY the default keeps the flag.
      // `others` is empty here because nothing was read, not because there is
      // nobody else — so the hand-it-to-an-heir branch below would find no
      // heir, drop the flag, and leave the customer with no default at all.
      // That is the exact state that makes checkout insert a fresh address row
      // on every order. Keeping a default the customer asked to remove is a
      // far smaller wrong than silently having none; they can move it from the
      // address list once the connection is back.
      (!lookupOk && !!existing?.is_default);

    const payload: Record<string, unknown> = {
      customer_id: customerId,
      label: label.trim() || null,
      full_address: address,
      landmark: landmark.trim() || null,
      is_default: wantDefault,
      // The location keys are present only when the pin was captured or
      // cleared on this screen. A save that did not touch the pin leaves the
      // row's coordinates, its provenance and its timestamp exactly as they
      // were — see `pinTouched` above.
      ...(pinTouched || !existing
        ? {
            lat: coords?.lat ?? null,
            lng: coords?.lng ?? null,
            geo_accuracy_m: coords?.accuracy ?? null,
            geo_source: coords ? 'gps' : null,
            geo_updated_at: coords ? new Date().toISOString() : null,
          }
        : {}),
    };

    // Write the row FIRST, reconcile the default flag after.
    //
    // The original order was the other way round — clear every default, then
    // write — which meant a write that failed for any reason (offline, a
    // constraint, a dropped connection) left the customer with no default at
    // all. Checkout answers a missing default by inserting a fresh address
    // row, so one failed save here quietly turned into a duplicate address
    // per order from then on. Writing first can at worst leave two defaults
    // for a moment, and checkout already takes the newest of those.
    const written = existing
      ? await supabase.from('addresses').update(payload).eq('id', existing.id).select('id').single()
      : await supabase.from('addresses').insert(payload).select('id').single();

    if (written.error || !written.data) {
      setSaving(false);
      console.error('[AddressEdit] save failed:', written.error?.message);
      toast(t('addressSaveFailed'), 'error');
      return;
    }
    const savedId: string = written.data.id;

    // Reconciliation only runs when the sibling list is real. On a failed
    // lookup `others` is empty because nothing was READ, not because there is
    // nobody else — and acting on that emptiness is what turned a fixable
    // network blip into a customer with no default address at all.
    if (lookupOk) {
      if (wantDefault) {
        if (others.length > 0) {
          const { error: demoteError } = await supabase
            .from('addresses')
            .update({ is_default: false })
            .eq('customer_id', customerId)
            .neq('id', savedId);
          // Not fatal: the address saved, and two defaults is a recoverable
          // state that checkout resolves by taking the most recent.
          if (demoteError) console.error('[AddressEdit] demote failed:', demoteError.message);
        }
      } else if (existing?.is_default) {
        // Handing the flag away rather than dropping it: a customer with
        // addresses but no default is the state that spawns duplicates.
        const heir = others[0]?.id;
        if (heir) {
          const { error: promoteError } = await supabase
            .from('addresses')
            .update({ is_default: true })
            .eq('id', heir);
          if (promoteError) console.error('[AddressEdit] promote failed:', promoteError.message);
        }
      }
    }

    setSaving(false);
    // When the switch was overridden — the only address, or a lookup that
    // failed while this row held the flag — say so. Otherwise it silently
    // reappears switched on the next time they open the address, with nothing
    // to explain why their change did not stick.
    // The two cases where the switch was genuinely overridden: this is the
    // only address, or the lookup failed while this row held the flag. The
    // repair case (clause 3, where nothing anywhere was the default) is
    // excluded on purpose — "this stays your default" is a strange thing to
    // say about a row that was never the default to begin with.
    const overridden =
      !isDefault && (isOnly || (!lookupOk && !!existing?.is_default));
    toast(overridden ? t('addressStaysDefault') : t('addressSaved'), overridden ? 'info' : 'success');
    navigation.goBack();
  };

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={existing ? t('editAddress') : t('newAddress')}
        subtitle={t('addressesEyebrow')}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {/* First on the page, before the typing starts: for most people this
            one tap replaces the whole form. */}
        <LocationButton coords={coords} onResolved={onLocated} />
        {coords ? (
          <View style={s.pinRow}>
            <Icon name="pin" size={15} color={colors.muted} />
            <Text style={s.pinText} numberOfLines={1}>{formatCoords(coords)}</Text>
            <TouchableOpacity onPress={clearPin} hitSlop={slopTo(20)}>
              <Text style={s.pinClear}>{t('locationRemove')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <Card style={s.card}>
          <Text style={s.fieldLabel}>{t('addressLabelField')}</Text>
          <View style={s.presets}>
            {PRESETS.map((preset) => {
              const presetText = t(preset.labelKey);
              const active = label.trim().toLowerCase() === presetText.toLowerCase();
              return (
                <TouchableOpacity
                  key={preset.key}
                  activeOpacity={0.8}
                  style={[s.preset, active && s.presetActive]}
                  onPress={() => setLabel(active ? '' : presetText)}
                >
                  <Icon
                    name={preset.icon}
                    size={17}
                    color={active ? colors.onAccent : colors.green900}
                  />
                  <Text style={[s.presetText, active && s.presetTextActive]}>{presetText}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Field
            label={t('addressLabelField')}
            value={label}
            onChangeText={setLabel}
            placeholder={t('labelHome')}
            hint={t('addressLabelHint')}
            maxLength={24}
            style={s.field}
          />

          <Field
            label={t('addressLineField')}
            value={fullAddress}
            onChangeText={(next) => {
              setFullAddress(next);
              if (error) setError(null);
            }}
            placeholder={t('addressPlaceholder')}
            multiline
            maxLength={220}
            error={error}
            style={s.field}
          />

          <Field
            label={`${t('landmarkField')} · ${t('optional')}`}
            value={landmark}
            onChangeText={setLandmark}
            placeholder={t('landmarkPlaceholder')}
            maxLength={90}
            style={s.field}
          />
        </Card>

        <Card style={s.defaultCard}>
          <View style={s.defaultText}>
            <Text style={s.defaultTitle}>{t('makeDefault')}</Text>
            <Text style={s.defaultSub}>{t('addressLabelHint')}</Text>
          </View>
          <Toggle value={isDefault} onValueChange={setIsDefault} />
        </Card>

        <Button
          label={t('saveAddress')}
          variant="dark"
          icon="check"
          loading={saving}
          onPress={save}
          style={s.saveBtn}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },

  pinRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: -spacing.sm, paddingHorizontal: spacing.xs,
  },
  pinText: { flex: 1, fontSize: 11, fontFamily: 'Figtree-Bold', color: colors.muted },
  pinClear: { fontSize: 11, fontFamily: 'Figtree-ExtraBold', color: colors.danger },

  card: { gap: 0 },
  fieldLabel: { ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Regular', color: colors.muted, marginBottom: spacing.sm },
  presets: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  preset: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 42,
    paddingVertical: 9, paddingHorizontal: spacing.md,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  presetActive: { backgroundColor: colors.green900, borderColor: colors.green900 },
  presetText: { fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.body },
  presetTextActive: { color: colors.onAccent },
  field: { marginTop: spacing.lg },

  defaultCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  defaultText: { flex: 1 },
  defaultTitle: { ...typo.bodyStrong, color: colors.ink },
  defaultSub: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },

  saveBtn: { marginTop: spacing.sm },
});
