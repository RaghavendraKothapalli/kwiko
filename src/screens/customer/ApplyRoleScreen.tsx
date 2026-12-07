import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { VERTICALS, Vertical } from '../../lib/catalog';
import { colors, radius, spacing, fonts, icon as iconSize, type as typo } from '../../lib/theme';
import { Button, ScreenHeader, Card, Field, EmptyState } from '../../components/ui';
import { Icon, IconName } from '../../components/Icon';
import { useToast } from '../../components/Toast';

// "I want to sell on Kwiko" / "I want to deliver for Kwiko".
//
// WHAT THIS SCREEN DOES NOT DO
// It does not grant anything. Submitting this writes a row to
// role_applications and that is the whole of its power — the database trigger
// in 010_auth_roles.sql forces status to 'pending' and blanks the review
// fields no matter what the client sends. Somebody becomes a merchant when
// their phone number appears on a shops row, and a delivery partner when
// their riders row reads 'approved'. Both of those are yours to do, in the
// table editor, after you have spoken to them.
//
// That separation is the point. A table a stranger can insert into must never
// be the same table that decides what a stranger is allowed to do.
//
// AND WHAT HAPPENS AFTER YOU APPROVE
// Nothing pushes to their phone. The next time they open the app, AuthContext
// re-asks the database who they are, gets a different answer, and App.tsx
// renders the other half of the app. No reinstall, no logout, no phone call.

type Kind = 'merchant' | 'delivery';

const VEHICLES: { key: string; labelKey: 'vehicleBike' | 'vehicleCycle' | 'vehicleAuto' | 'vehicleFoot'; icon: IconName }[] = [
  { key: 'bike', labelKey: 'vehicleBike', icon: 'bike' },
  { key: 'cycle', labelKey: 'vehicleCycle', icon: 'bike' },
  { key: 'auto', labelKey: 'vehicleAuto', icon: 'car' },
  { key: 'foot', labelKey: 'vehicleFoot', icon: 'route' },
];

export default function ApplyRoleScreen({ navigation, route }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { phone, fullName, pendingKind, refreshIdentity } = useAuth();

  const [kind, setKind] = useState<Kind | null>(route?.params?.kind ?? null);
  const [name, setName] = useState(fullName ?? '');
  const [shopName, setShopName] = useState('');
  const [shopKind, setShopKind] = useState<Vertical>('grocery');
  const [shopAddress, setShopAddress] = useState('');
  const [vehicle, setVehicle] = useState<string | null>(null);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Somebody who already applied sees the waiting state instead of a form
  // they would only be filling in a second time. The unique index in the
  // migration would reject the duplicate anyway; this explains it first.
  if (sent || pendingKind) {
    return (
      <View style={s.flex}>
        <ScreenHeader title={t('workWithUs')} onBack={() => navigation.goBack()} />
        <View style={s.centered}>
          <EmptyState
            icon="checkCircle"
            title={t('applySentTitle')}
            subtitle={t('applySentSub')}
            actionLabel={t('backToHome')}
            onAction={() => navigation.goBack()}
          />
        </View>
      </View>
    );
  }

  const submit = async () => {
    setError(null);
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError(t('applyNameRequired'));
      return;
    }
    if (kind === 'merchant' && shopName.trim().length < 2) {
      setError(t('applyShopNameRequired'));
      return;
    }
    if (kind === 'delivery' && !vehicle) {
      setError(t('applyVehicleRequired'));
      return;
    }

    setSaving(true);
    const { error: err } = await supabase.from('role_applications').insert({
      kind,
      full_name: cleanName,
      phone: phone ?? '',
      shop_name: kind === 'merchant' ? shopName.trim() : null,
      shop_category: kind === 'merchant' ? shopKind : null,
      shop_address: kind === 'merchant' ? shopAddress.trim() || null : null,
      vehicle_type: kind === 'delivery' ? vehicle : null,
      vehicle_number: kind === 'delivery' ? vehicleNumber.trim().toUpperCase() || null : null,
    });
    setSaving(false);

    if (err) {
      // 23505 is the unique index on one live application per person per
      // kind — a real answer, not a failure, so it gets its own sentence.
      if (err.code === '23505') {
        setError(t('applyAlreadyPending'));
        refreshIdentity();
        return;
      }
      console.error('[apply] insert failed:', err.message);
      setError(t('applyFailed'));
      return;
    }

    setSent(true);
    toast(t('applySentTitle'), 'success');
    refreshIdentity();
  };

  // --- The chooser ---------------------------------------------------------

  if (!kind) {
    return (
      <View style={s.flex}>
        <ScreenHeader
          title={t('workWithUs')}
          subtitle={t('workWithUsSub')}
          onBack={() => navigation.goBack()}
        />
        <ScrollView contentContainerStyle={s.body}>
          <ChoiceCard
            icon="shops"
            title={t('applyMerchant')}
            subtitle={t('applyMerchantSub')}
            onPress={() => setKind('merchant')}
          />
          <ChoiceCard
            icon="bike"
            title={t('applyDelivery')}
            subtitle={t('applyDeliverySub')}
            onPress={() => setKind('delivery')}
          />
        </ScrollView>
      </View>
    );
  }

  // --- The form ------------------------------------------------------------

  return (
    <View style={s.flex}>
      <ScreenHeader
        title={kind === 'merchant' ? t('applyMerchant') : t('applyDelivery')}
        onBack={() => (route?.params?.kind ? navigation.goBack() : setKind(null))}
      />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Card style={s.formCard}>
          <Field
            label={t('applyYourName')}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            maxLength={60}
          />

          {kind === 'merchant' ? (
            <>
              <Field
                label={t('applyShopName')}
                value={shopName}
                onChangeText={setShopName}
                autoCapitalize="words"
                maxLength={60}
              />

              <View>
                <Text style={s.label}>{t('applyShopKind')}</Text>
                <View style={s.chips}>
                  {VERTICALS.map((v) => {
                    const on = shopKind === v.key;
                    return (
                      <TouchableOpacity
                        key={v.key}
                        style={[s.chip, on && s.chipOn]}
                        onPress={() => setShopKind(v.key)}
                        activeOpacity={0.8}
                      >
                        <Text style={[s.chipText, on && s.chipTextOn]}>{t(v.labelKey)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <Field
                label={t('applyShopAddress')}
                value={shopAddress}
                onChangeText={setShopAddress}
                multiline
                maxLength={200}
              />
            </>
          ) : (
            <>
              <View>
                <Text style={s.label}>{t('applyVehicle')}</Text>
                <View style={s.chips}>
                  {VEHICLES.map((v) => {
                    const on = vehicle === v.key;
                    return (
                      <TouchableOpacity
                        key={v.key}
                        style={[s.chip, s.chipWide, on && s.chipOn]}
                        onPress={() => setVehicle(v.key)}
                        activeOpacity={0.8}
                      >
                        <Icon
                          name={v.icon}
                          size={iconSize.sm}
                          color={on ? colors.onAccent : colors.muted}
                        />
                        <Text style={[s.chipText, on && s.chipTextOn]}>{t(v.labelKey)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Hidden for somebody on foot or on a cycle, because neither
                  has a number plate and an empty required-looking box is how
                  you get "NA" typed into a database column. */}
              {vehicle === 'bike' || vehicle === 'auto' ? (
                <Field
                  label={t('applyVehicleNumber')}
                  value={vehicleNumber}
                  onChangeText={setVehicleNumber}
                  autoCapitalize="characters"
                  maxLength={16}
                />
              ) : null}
            </>
          )}
        </Card>

        {error ? (
          <View style={s.errorBox}>
            <Icon name="info" size={18} color={colors.warn} />
            <Text style={s.errorText}>{error}</Text>
          </View>
        ) : null}

        <Button
          label={saving ? t('pleaseWait') : t('applySubmit')}
          onPress={submit}
          loading={saving}
          style={s.submit}
        />
      </ScrollView>
    </View>
  );
}

function ChoiceCard({
  icon, title, subtitle, onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
      <Card style={s.choice}>
        <View style={s.choiceIcon}>
          <Icon name={icon} size={iconSize.lg} color={colors.green900} />
        </View>
        <View style={s.choiceText}>
          <Text style={s.choiceTitle}>{title}</Text>
          <Text style={s.choiceSub}>{subtitle}</Text>
        </View>
        <Icon name="chevronRight" size={iconSize.sm} color={colors.faint} />
      </Card>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.lg, gap: spacing.md },
  centered: { flex: 1, justifyContent: 'center' },

  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  choiceIcon: {
    width: 52, height: 52, borderRadius: radius.md,
    backgroundColor: colors.green100, alignItems: 'center', justifyContent: 'center',
  },
  choiceText: { flex: 1, gap: 3 },
  choiceTitle: { ...typo.h3, color: colors.ink },
  choiceSub: { ...typo.small, color: colors.muted, lineHeight: 18 },

  formCard: { gap: spacing.lg },
  label: { ...typo.small, color: colors.muted, marginBottom: spacing.sm, fontFamily: fonts.bold },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: 11, paddingHorizontal: spacing.lg,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
  },
  chipWide: { minWidth: '46%' },
  chipOn: { backgroundColor: colors.green900, borderColor: colors.green900 },
  chipText: { ...typo.small, color: colors.body },
  chipTextOn: { color: colors.onAccent, fontFamily: fonts.bold },

  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.warnBg, borderRadius: radius.md, padding: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12.5, color: colors.warn, lineHeight: 18, fontFamily: fonts.semibold },

  submit: { marginTop: spacing.sm },
});
