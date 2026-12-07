import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useCart } from '../../lib/CartContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, radius, spacing, type as typo, layout, icon, slopTo } from '../../lib/theme';
import { useDisplay, fs, STEP_LABEL_KEYS } from '../../lib/DisplayContext';
import { Icon } from '../../components/Icon';
import { SUPPORT_PHONE, APP_VERSION } from '../../lib/config';
import { Avatar, Button, Card, EmptyState, IconButton, ListRow, Skeleton } from '../../components/ui';
import { Toggle } from '../../components/merchantUi';
import {
  getNotificationPrefs, setNotificationPref, NotificationPrefs,
} from '../../lib/notifications';


// Statuses that mean "this order is still moving" — everything except the two
// terminal ones. Written as the exclusion rather than a list of five so a new
// intermediate status added later is counted as active automatically.
const TERMINAL = ['delivered', 'cancelled'];

// Deliberately two numbers, not three. A lifetime-spend figure used to sit
// here beside them, and it was the wrong thing to greet a customer with: it
// is the one statistic on this screen that serves nobody who is looking at
// it. "You have given us ₹6,002" answers a question the shop wants to ask,
// not one the customer came here with, and seeing a running total of your own
// grocery money every time you open your account is a small reason to open it
// less. Orders and Active both point at something to DO — a receipt to find,
// a delivery to chase. That is what belongs above the fold.
interface Stats {
  orders: number;
  active: number;
}

export default function AccountScreen({ navigation }: any) {
  const { t, language, toggleLanguage } = useLanguage();
  const {
    scale: textScale, stepIndex, canShrink, canGrow, shrink, grow,
  } = useDisplay();
  const { toast } = useToast();
  const { customerId, phone, fullName, logout, pendingKind } = useAuth();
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
      .select('status')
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
          // No navigation at all. logout() clears the Supabase session, and
          // App.tsx renders the login tree the moment there is no session —
          // the customer stack this screen lives in is unmounted out from
          // under it. The reset() that used to be here now names a route that
          // does not exist in this tree, because login is a different tree.
          logout();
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
          // Signing out is the only way back to the login tree now, and this
          // state is only reachable at all if a session exists but the
          // customer row behind it does not — rare, and recoverable exactly
          // this way.
          onAction={() => logout()}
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
              <Skeleton width="34%" height={18} />
              <Skeleton width="34%" height={18} />
            </View>
          )}
        </View>
      </View>

      {/* Three tiles for the three things anyone actually opens this screen
          to do. They duplicate rows that exist further down on purpose: the
          list below is complete, and complete lists are slow to read. A
          shopper checking where an order got to should not have to parse four
          section headers to find "Orders". */}
      <View style={s.quickRow}>
        <QuickTile
          icon="navOrders"
          label={t('menuOrders')}
          onPress={() => navigation.navigate('COrders')}
        />
        <QuickTile
          icon="phone"
          label={t('quickSupport')}
          onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
        />
        <QuickTile
          icon="pin"
          label={t('menuAddresses')}
          onPress={() => navigation.navigate('AddressList')}
        />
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
        />

        {/* Not a ListRow: this is the one setting on the screen that is
            adjusted rather than navigated to, and it needs two controls and a
            live sample rather than a value and a chevron. The sample is the
            point — a customer setting text size wants to see the size, not a
            word describing it, and the sample is drawn at the same scale the
            product cards will use. */}
        <View style={s.textSize}>
          <View style={s.textSizeHead}>
            <View style={s.textSizeIcon}>
              <Icon name="filters" size={icon.sm} color={colors.green900} />
            </View>
            <View style={s.textSizeLabels}>
              <Text style={s.textSizeLabel}>{t('menuTextSize')}</Text>
              <Text style={s.textSizeHint}>{t('menuTextSizeHint')}</Text>
            </View>
          </View>

          <View style={s.textSizeRow}>
            <TouchableOpacity
              style={[s.textSizeBtn, !canShrink && s.textSizeBtnOff]}
              onPress={shrink}
              disabled={!canShrink}
              hitSlop={slopTo(44)}
              accessibilityRole="button"
              accessibilityLabel={t('textSizeSmaller')}
            >
              <Icon
                name="minus"
                size={icon.md}
                color={canShrink ? colors.ink : colors.disabledFg}
              />
            </TouchableOpacity>

            <View style={s.textSizeSample}>
              <Text style={[s.textSizeSampleText, { fontSize: fs(15, textScale) }]}>
                {t(STEP_LABEL_KEYS[stepIndex])}
              </Text>
            </View>

            <TouchableOpacity
              style={[s.textSizeBtn, !canGrow && s.textSizeBtnOff]}
              onPress={grow}
              disabled={!canGrow}
              hitSlop={slopTo(44)}
              accessibilityRole="button"
              accessibilityLabel={t('textSizeBigger')}
            >
              <Icon
                name="plus"
                size={icon.md}
                color={canGrow ? colors.ink : colors.disabledFg}
              />
            </TouchableOpacity>
          </View>
        </View>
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

      {/* The way in for a customer who wants to become a shop or a partner.
          Placed here rather than on the home screen deliberately: this is a
          thing a handful of people in town do once, not a thing a shopper
          needs in their way every time they buy onions. The row states where
          an application already stands rather than silently offering the
          form again. */}
      <Text style={s.sectionTitle}>{t('workWithUs')}</Text>
      <Card style={s.group}>
        <ListRow
          icon="shops"
          label={pendingKind ? t('applySentTitle') : t('workWithUs')}
          value={pendingKind ? t('applyAlreadyPending') : undefined}
          onPress={() => navigation.navigate('Apply')}
          last
        />
      </Card>

      <Text style={s.sectionTitle}>{t('sectionSupport')}</Text>
      <Card style={s.group}>
        <ListRow
          icon="phone"
          label={t('helpCallUs')}
          value={SUPPORT_PHONE}
          onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
        />
        <ListRow
          icon="shield"
          label={t('termsTitle')}
          onPress={() => navigation.navigate('Legal', { role: 'customer' })}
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

/** One of the three shortcut tiles under the identity header. Square-ish and
 *  equal-width, because three tiles of visibly different sizes read as a
 *  ranking nobody intended. */
function QuickTile({
  icon, label, onPress,
}: { icon: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={s.quickTile} onPress={onPress} activeOpacity={0.8}>
      <View style={s.quickIcon}>
        <Icon name={icon} size={22} color={colors.green900} />
      </View>
      <Text style={s.quickLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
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
  eyebrow: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted },
  name: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },
  phone: { fontSize: 12.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 2 },
  headerTitle: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },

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
  statRetryText: { flex: 1, fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.onDarkMuted },
  statRetryAction: {
    fontSize: 12, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, textDecorationLine: 'underline',
  },
  // Two stats where there were three, so each one can afford to be read from
  // across a room rather than squinted at.
  /* Catalogue text size */
  textSize: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg },
  textSizeHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  textSizeIcon: {
    width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  textSizeLabels: { flex: 1 },
  textSizeLabel: { ...typo.bodyStrong, color: colors.ink },
  textSizeHint: { ...typo.small, fontFamily: 'Figtree-Medium', color: colors.muted, marginTop: 2 },
  textSizeRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginTop: spacing.md,
  },
  // 48dp square: this is a repeat-tap control, so it gets a real target
  // rather than the minimum one.
  textSizeBtn: {
    width: 48, height: 48, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  // States itself rather than fading — a half-transparent control at the end
  // of its range reads as broken, not as "this is as far as it goes".
  textSizeBtnOff: { backgroundColor: colors.disabledBg, borderColor: colors.disabledFg },
  textSizeSample: {
    flex: 1, minHeight: 48, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm,
  },
  textSizeSampleText: { fontFamily: 'Figtree-Bold', color: colors.ink },

  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontSize: 21, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, letterSpacing: -0.3 },
  statLabel: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 3 },
  statDivider: { width: 1, height: 30, backgroundColor: colors.onDarkBorder },

  quickRow: {
    flexDirection: 'row', gap: spacing.md,
    marginHorizontal: spacing.lg, marginTop: spacing.xl,
  },
  quickTile: {
    flex: 1, alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line,
    paddingVertical: spacing.lg, paddingHorizontal: spacing.sm,
  },
  quickIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  quickLabel: { fontSize: 11.5, fontFamily: 'Figtree-Bold', color: colors.body },

  sectionTitle: {
    // Uppercase and tracked out: a section header that looks like the rows
    // beneath it is not a header, it is just the first row set slightly
    // differently. Caps plus letterSpacing is what makes the scan work.
    ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Bold', color: colors.muted,
    letterSpacing: 0.9, textTransform: 'uppercase',
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  group: { marginHorizontal: spacing.lg, paddingVertical: 2 },

  logoutWrap: { marginHorizontal: spacing.lg, marginTop: spacing.xxl },
  footerNote: {
    ...typo.small, color: colors.muted, textAlign: 'center',
    marginTop: spacing.xxl, marginHorizontal: spacing.xxl, lineHeight: 18, fontFamily: 'Figtree-Medium',
  },
  version: { fontSize: 11, color: colors.faint, textAlign: 'center', marginTop: 6, fontFamily: 'Figtree-SemiBold' },
});
