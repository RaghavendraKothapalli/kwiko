import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, StatusBar, TextInput } from 'react-native';
import { colors, radius, spacing, type as typo } from '../lib/theme';
import { useLanguage } from '../lib/LanguageContext';
import { Icon, IconName } from '../components/Icon';
import { Button, Card } from '../components/ui';

// Temporary dev entry point. In the shipped app, role is resolved
// automatically from the logged-in phone number (is it in `customers` or
// `shops`?) — this screen just lets you jump into either mode while building.
//
// The shop id field below is dev-only scaffolding too: with only one real
// merchant login flow away, this is the fastest way to preview any shop's
// order queue without hand-editing navigation code each time.
const DEFAULT_TEST_SHOP_ID = '818c3ec3-ca8a-4a18-afe2-457dbdd1592a';

export default function RoleSelectScreen({ navigation }: any) {
  const { language, toggleLanguage, t } = useLanguage();
  const [shopId, setShopId] = useState(DEFAULT_TEST_SHOP_ID);

  const roles: { key: string; icon: IconName; title: string; sub: string; onPress: () => void }[] = [
    {
      key: 'customer',
      icon: 'bag',
      title: t('customerApp'),
      sub: t('customerAppSub'),
      onPress: () => navigation.navigate('CustomerLogin'),
    },
  ];

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" />

      <TouchableOpacity style={s.langBtn} onPress={toggleLanguage}>
        <Text style={s.langBtnText}>{language === 'te' ? 'English' : 'తెలుగు'}</Text>
      </TouchableOpacity>

      <View style={s.brand}>
        <Image source={require('../../assets/kwiko-logo.png')} style={s.logo} />
        <Text style={s.appName}>{t('appName')}</Text>
        <Text style={s.tagline}>{t('tagline')}</Text>
        <View style={s.devPill}>
          <Text style={s.devPillText}>{t('devPreview')}</Text>
        </View>
      </View>

      <View style={s.roles}>
        {roles.map((role) => (
          <TouchableOpacity key={role.key} activeOpacity={0.85} onPress={role.onPress}>
            <Card style={s.roleCard}>
              <View style={s.roleIcon}>
                <Icon name={role.icon} size={24} color={colors.green900} />
              </View>
              <View style={s.roleText}>
                <Text style={s.roleTitle}>{role.title}</Text>
                <Text style={s.roleSub}>{role.sub}</Text>
              </View>
              <Icon name="chevronRight" size={19} color={colors.faint} />
            </Card>
          </TouchableOpacity>
        ))}

        <Card style={s.merchantCard}>
          <View style={s.merchantHeader}>
            <View style={s.roleIcon}>
              <Icon name="shops" size={24} color={colors.green900} />
            </View>
            <View style={s.roleText}>
              <Text style={s.roleTitle}>{t('merchantMode')}</Text>
              <Text style={s.roleSub}>{t('merchantModeSub')}</Text>
            </View>
          </View>

          <Text style={s.fieldLabel}>{t('testShopIdLabel')}</Text>
          <TextInput
            style={s.shopIdInput}
            value={shopId}
            onChangeText={setShopId}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t('testShopIdLabel')}
            placeholderTextColor={colors.faint}
          />
          <Text style={s.fieldHint}>{t('testShopIdHint')}</Text>

          <Button
            label={t('openMerchantMode')}
            variant="dark"
            disabled={!shopId.trim()}
            onPress={() => navigation.navigate('MerchantShop', { shopId: shopId.trim() })}
            style={s.merchantBtn}
          />
        </Card>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.xl, paddingTop: 64 },
  langBtn: {
    alignSelf: 'flex-end', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7,
  },
  langBtnText: { fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.body },
  brand: { alignItems: 'center', marginTop: spacing.xxl, marginBottom: spacing.xxxl },
  logo: { width: 76, height: 76, borderRadius: 22 },
  appName: { ...typo.display, color: colors.green900, marginTop: spacing.lg },
  tagline: { ...typo.body, color: colors.muted, marginTop: 2 },
  devPill: {
    marginTop: spacing.lg, backgroundColor: colors.warnBg, borderRadius: radius.pill,
    paddingHorizontal: 12, paddingVertical: 5,
  },
  devPillText: { fontSize: 10.5, fontFamily: 'Figtree-ExtraBold', color: colors.warn, letterSpacing: 0.6 },
  roles: { gap: spacing.md },
  roleCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  roleIcon: {
    width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  roleText: { flex: 1 },
  roleTitle: { ...typo.h3, color: colors.ink },
  roleSub: { ...typo.small, color: colors.muted, marginTop: 3, fontFamily: 'Figtree-Medium' },

  merchantCard: { gap: spacing.sm },
  merchantHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.xs },
  fieldLabel: { ...typo.small, color: colors.body, fontFamily: 'Figtree-Bold', marginTop: spacing.sm },
  shopIdInput: {
    fontSize: 13, fontFamily: 'Figtree-Regular', color: colors.ink, backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.line,
    paddingHorizontal: spacing.md, paddingVertical: 11,
  },
  fieldHint: { ...typo.small, color: colors.faint, fontFamily: 'Figtree-Medium', lineHeight: 16 },
  merchantBtn: { marginTop: spacing.sm },
});
