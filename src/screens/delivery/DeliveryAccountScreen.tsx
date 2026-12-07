import React from 'react';
import { View, Text, ScrollView, StyleSheet, StatusBar, Linking, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/AuthContext';
import { useDelivery } from '../../lib/DeliveryContext';
import { useLanguage } from '../../lib/LanguageContext';
import { SUPPORT_PHONE, APP_VERSION } from '../../lib/config';
import { colors, spacing, layout, type as typo } from '../../lib/theme';
import { Card, ListRow, Avatar } from '../../components/ui';
import { Toggle } from '../../components/merchantUi';

// The partner's own account: who they are, whether they are working, and the
// two links they will actually reach for — the terms they agreed to, and a
// human being to call when something has gone wrong on the road.
export default function DeliveryAccountScreen({ navigation }: any) {
  const { t, language, toggleLanguage } = useLanguage();
  const insets = useSafeAreaInsets();
  const { fullName, phone, logout } = useAuth();
  const { online, settingOnline, goOnline, goOffline, currentJob } = useDelivery();

  const confirmLogout = () => {
    Alert.alert(t('logoutConfirm'), t('logoutConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('logoutConfirm'), style: 'destructive', onPress: () => logout() },
    ]);
  };

  const setOnline = (next: boolean) => {
    // Going offline mid-delivery would stop the customer's map while somebody
    // is still waiting at the door for that exact order. The switch is simply
    // not available until the job in hand is finished.
    if (!next && currentJob) {
      Alert.alert(t('dCurrentJob'), t('dConfirmDeliveredSub'));
      return;
    }
    if (next) goOnline();
    else goOffline();
  };

  return (
    <View style={s.flex}>
      <StatusBar barStyle="light-content" />
      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <View style={s.headerRow}>
          <Avatar name={fullName || undefined} size={54} />
          <View style={s.headerText}>
            <Text style={s.name} numberOfLines={1}>{fullName || t('dGreeting')}</Text>
            <Text style={s.phone}>{phone ?? ''}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[s.body, { paddingBottom: layout.tabBarSpace + spacing.lg }]}
      >
        <Card padded={false} style={s.card}>
          <View style={s.toggleRow}>
            <View style={s.toggleText}>
              <Text style={s.toggleLabel}>{online ? t('dOnline') : t('dOffline')}</Text>
              <Text style={s.toggleHint}>
                {online ? t('dOnlineHint') : t('dGoOnlineHint')}
              </Text>
            </View>
            <Toggle value={online} onValueChange={setOnline} disabled={settingOnline} />
          </View>
        </Card>

        <Card padded={false} style={s.card}>
          <ListRow
            icon="shield"
            label={t('termsTitle')}
            onPress={() => navigation.navigate('Legal', { role: 'delivery' })}
          />
          <ListRow
            icon="phone"
            label={t('helpCallUs')}
            onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {})}
          />
          <ListRow
            icon="chat"
            label={language === 'te' ? 'English' : 'తెలుగు'}
            onPress={toggleLanguage}
            last
          />
        </Card>

        <Card padded={false} style={s.card}>
          <ListRow icon="power" label={t('logoutConfirm')} tone="danger" onPress={confirmLogout} last />
        </Card>

        <Text style={s.version}>v{APP_VERSION}</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },

  header: {
    backgroundColor: colors.headerBg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.goldLine,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  headerText: { flex: 1, gap: 2 },
  name: { ...typo.h2, color: colors.onDark },
  phone: { ...typo.small, color: colors.onDarkMuted },

  body: { padding: spacing.lg, gap: spacing.lg },
  card: { overflow: 'hidden' },

  toggleRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: spacing.lg, padding: spacing.lg,
  },
  toggleText: { flex: 1, gap: 3 },
  toggleLabel: { ...typo.h3, color: colors.ink },
  toggleHint: { ...typo.small, color: colors.muted, lineHeight: 18 },

  version: { ...typo.tiny, color: colors.faint, textAlign: 'center', marginTop: spacing.md },
});
