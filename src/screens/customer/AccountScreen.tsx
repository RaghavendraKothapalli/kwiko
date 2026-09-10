import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useCart } from '../../lib/CartContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, radius, spacing, type as typo, money, layout } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Avatar, Button, Card, EmptyState, IconButton, ListRow, Skeleton } from '../../components/ui';
import { Toggle } from '../../components/merchantUi';
import {
  getNotificationPrefs, setNotificationPref, NotificationPrefs,
} from '../../lib/notifications';

const SUPPORT_NUMBER = '+919030242869';
const APP_VERSION = '1.0.0';

// Statuses that mean "this order is still moving" — everything except the two
// terminal ones. Written as the exclusion rather than a list of five so a new
// intermediate status added later is counted as active automatically.
const TERMINAL = ['delivered', 'cancelled'];

interface Stats {
  orders: number;
  active: number;
  spent: number;
}

export default function AccountScreen({ navigation }: any) {
  const { t, language, toggleLanguage } = useLanguage();
  const { toast } = useToast();
  const { customerId, phone, fullName, logout } = useAuth();
  const { clearCart } = useCart();

  const [stats, setStats] = useState<Stats | null>(null);
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    order_updates: true, cart_reminders: true, promotions: true, restock_alerts: true,
  });
  // `stats` is only ever set on success, so a single failed query left the
  // three tiles pulsing forever with no message and no retry — on a screen
  // whose entire job is "here is your account", a permanent loading state
  // reads as a hung app.
  const [statsFailed, setStatsFailed] = useState(false);
  const [statsRetrying, setStatsRetrying] = useState(false);
  const statsRetryingRef = useRef(false);

  const loadStats = useCallback(async () => {
    if (!customerId) {
      setStats(null);
      return;
    }
    // Without this the retry row is inert on screen while the request runs,
    // so a second failure looks exactly like the tap never registering — and
    // the obvious response to that is to keep tapping. The ref does the
    // guarding, since `disabled` is driven by state that is a render behind.
    if (statsRetryingRef.current) return;
    statsRetryingRef.current = true;
    setStatsRetrying(true);
    const { data, error } = await supabase
      .from('orders')
      .select('status, total_amount')
      .eq('customer_id', customerId);
    statsRetryingRef.current = false;
    setStatsRetrying(false);

    if (error) {
      console.error('[Account] failed to load stats:', error.message);
      setStatsFailed(true);
      return;
    }
    setStatsFailed(false);

    const rows = data ?? [];
    setStats({
      orders: rows.length,
      active: rows.filter((o) => !TERMINAL.includes(o.status)).length,
      // Only delivered orders count as money actually spent — a cancelled
      // order was never paid for, and counting it would inflate the number
      // the customer sees against what left their pocket.
      spent: rows
        .filter((o) => o.status === 'delivered')
        .reduce((sum, o) => sum + Number(o.total_amount ?? 0), 0),
    });
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats])
  );

  useFocusEffect(
    useCallback(() => {
      if (!customerId) return;
      getNotificationPrefs('customer', customerId).then(setPrefs);
    }, [customerId])
  );

  // Optimistic, like setShopOpen on the merchant side: a settings toggle
  // that waits for a round trip before moving reads as broken under a slow
  // connection, and a failed write is rare enough that reverting on error is
  // the right trade.
  //
  // Per-key sequence guard (same idea as MerchantContext's openWriteId /
  // OrderTrackingScreen's tipSeq): two rapid taps on the same toggle fire two
  // overlapping writes, and network order is not call order. Without this, a
  // failure response for the FIRST tap can arrive after the SECOND tap's
  // request already succeeded, reverting the toggle to the opposite of what
  // is actually stored. Only the most recently dispatched write for a given
  // key is allowed to revert on failure.
  const prefSeq = useRef<Partial<Record<keyof NotificationPrefs, number>>>({});
  const savePref = (key: keyof NotificationPrefs, value: boolean) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    const seq = (prefSeq.current[key] ?? 0) + 1;
    prefSeq.current[key] = seq;
    setNotificationPref('customer', customerId, { [key]: value }).then((ok) => {
      if (!ok && prefSeq.current[key] === seq) {
        setPrefs((prev) => ({ ...prev, [key]: !value }));
      }
    });
  };

  const confirmLogout = () => {
    Alert.alert(t('logoutConfirm'), t('logoutConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('menuLogout'),
        style: 'destructive',
        onPress: () => {
          clearCart();
          logout();
          // reset, not navigate: LoginScreen used replace() to get here, so
          // CustomerLogin is no longer on the stack and navigate would PUSH
          // it — then its replace('Home') would leave two mounted copies of
          // the whole tab shell, compounding on every logout.
          navigation.getParent()?.reset({ index: 0, routes: [{ name: 'CustomerLogin' }] });
        },
      },
    ]);
  };

  /* --------------------------- Signed out --------------------------- */

  if (!customerId) {
    return (
      <View style={s.container}>
        <View style={s.header}>
          <Text style={s.eyebrow}>{t('accountEyebrow')}</Text>
          <Text style={s.headerTitle}>{t('accountGuest')}</Text>
        </View>
        <EmptyState
          icon="user"
          style={s.tabPad}
          title={t('accountGuest')}
          subtitle={t('accountGuestSub')}
          actionLabel={t('accountSignIn')}
          onAction={() =>
            navigation.getParent()?.reset({ index: 0, routes: [{ name: 'CustomerLogin' }] })
          }
        />
      </View>
    );
  }

  /* --------------------------- Signed in ---------------------------- */

  return (
    <ScrollView style={s.container} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={s.header}>
        <View style={s.identity}>
          <Avatar name={fullName} size={64} tone="yellow" />
          <View style={s.identityText}>
            <Text style={s.eyebrow}>{t('accountEyebrow')}</Text>
            <Text style={s.name} numberOfLines={1}>
              {fullName?.trim() || t('yourName')}
            </Text>
            <Text style={s.phone}>{phone}</Text>
          </View>
          {/* Was a 15px pencil in a 36px box with no slop. It is the only way
              to reach the profile from this header, so it gets a real one. */}
          <IconButton icon="edit" size={21} onPress={() => navigation.navigate('ProfileEdit')} />
        </View>

        <View style={s.statRow}>
          {stats ? (
            <>
              <Stat value={String(stats.orders)} label={t('statOrders')} />
              <View style={s.statDivider} />
              <Stat value={String(stats.active)} label={t('statActive')} />
              <View style={s.statDivider} />
              <Stat value={money(stats.spent)} label={t('statSpent')} />
            </>
          ) : statsFailed ? (
            <TouchableOpacity
              style={s.statRetry}
              onPress={loadStats}
              disabled={statsRetrying}
              activeOpacity={0.75}
            >
              <Icon name="alert" size={17} color={colors.onDarkMuted} />
              <Text style={s.statRetryText} numberOfLines={1}>{t('loadFailed')}</Text>
              <Text style={s.statRetryAction}>
                {statsRetrying ? t('loading') : t('retry')}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={s.statLoading}>
              <Skeleton width="28%" height={16} />
              <Skeleton width="28%" height={16} />
              <Skeleton width="28%" height={16} />
            </View>
          )}
        </View>
      </View>

      <Text style={s.sectionTitle}>{t('sectionAccount')}</Text>
      <Card style={s.group}>
        <ListRow
          icon="user"
          label={t('menuProfile')}
          value={fullName?.trim() || undefined}
          onPress={() => navigation.navigate('ProfileEdit')}
        />
        <ListRow icon="pin" label={t('menuAddresses')} onPress={() => navigation.navigate('AddressList')} />
        <ListRow
          icon="navOrders"
          label={t('menuOrders')}
          value={stats ? String(stats.orders) : undefined}
          onPress={() => navigation.navigate('COrders')}
          last
        />
      </Card>

      <Text style={s.sectionTitle}>{t('sectionPreferences')}</Text>
      <Card style={s.group}>
        <ListRow
          icon="info"
          label={t('menuLanguage')}
          value={language === 'te' ? 'తెలుగు' : 'English'}
          onPress={toggleLanguage}
          last
        />
      </Card>

      <Text style={s.sectionTitle}>{t('sectionNotifications')}</Text>
      <Card style={s.group}>
        <ListRow
          icon="bell"
          label={t('menuNotifications')}
          onPress={() => navigation.navigate('Notifications', { ownerType: 'customer', ownerId: customerId })}
        />
        <ListRow
          icon="checkCircle"
          label={t('prefOrderUpdates')}
          value={t('prefAlwaysOn')}
        />
        <ListRow
          icon="navCart"
          label={t('prefCartReminders')}
          right={<Toggle value={prefs.cart_reminders} onValueChange={(v) => savePref('cart_reminders', v)} />}
        />
        <ListRow
          icon="gift"
          label={t('prefPromotions')}
          right={<Toggle value={prefs.promotions} onValueChange={(v) => savePref('promotions', v)} />}
        />
        <ListRow
          icon="tag"
          label={t('prefRestockAlerts')}
          right={<Toggle value={prefs.restock_alerts} onValueChange={(v) => savePref('restock_alerts', v)} />}
          last
        />
      </Card>

      <Text style={s.sectionTitle}>{t('sectionSupport')}</Text>
      <Card style={s.group}>
        <ListRow
          icon="phone"
          label={t('helpCallUs')}
          value={SUPPORT_NUMBER}
          onPress={() => Linking.openURL(`tel:${SUPPORT_NUMBER}`)}
        />
        <ListRow icon="shops" label={t('menuAbout')} value={t('appName')} last />
      </Card>

      <View style={s.logoutWrap}>
        <Button label={t('menuLogout')} variant="danger" icon="power" onPress={confirmLogout} />
      </View>

      <Text style={s.footerNote}>{t('aboutLine')}</Text>
      <Text style={s.version}>
        {t('versionLabel')} {APP_VERSION}
      </Text>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  tabPad: { paddingBottom: layout.tabBarSpace },
  scroll: { paddingBottom: layout.tabBarSpace },

  header: {
    backgroundColor: colors.headerBg,
    // The gold lining, same edge and weight as every other header band.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  identityText: { flex: 1 },
  eyebrow: { ...typo.tiny, fontSize: 9.5, color: colors.onDarkMuted },
  name: { fontSize: 19, fontWeight: '800', color: colors.onDark, marginTop: 2 },
  phone: { fontSize: 12.5, fontWeight: '600', color: colors.onDarkMuted, marginTop: 2 },
  headerTitle: { fontSize: 19, fontWeight: '800', color: colors.onDark, marginTop: 2 },

  statRow: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: spacing.xl,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.lg,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.sm,
  },
  statLoading: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 4 },
  statRetry: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: 6, paddingHorizontal: spacing.sm,
  },
  statRetryText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.onDarkMuted },
  statRetryAction: {
    fontSize: 12, fontWeight: '800', color: colors.onDark, textDecorationLine: 'underline',
  },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontSize: 16, fontWeight: '800', color: colors.onDark },
  statLabel: { fontSize: 10, fontWeight: '600', color: colors.onDarkMuted, marginTop: 3 },
  statDivider: { width: 1, height: 26, backgroundColor: colors.onDarkBorder },

  sectionTitle: {
    ...typo.tiny, fontSize: 10, color: colors.muted,
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  group: { marginHorizontal: spacing.lg, paddingVertical: 2 },

  logoutWrap: { marginHorizontal: spacing.lg, marginTop: spacing.xxl },
  footerNote: {
    ...typo.small, color: colors.muted, textAlign: 'center',
    marginTop: spacing.xxl, marginHorizontal: spacing.xxl, lineHeight: 18, fontWeight: '500',
  },
  version: { fontSize: 11, color: colors.faint, textAlign: 'center', marginTop: 6, fontWeight: '600' },
});
