import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { useMerchant, startOfToday, payoutOf } from '../../lib/MerchantContext';
import { setOrderStatus } from '../../lib/orderActions';
import { colors, radius, spacing, type as typo, shadow, money } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';
import { Card, LoadingView, Pill } from '../../components/ui';
import { MerchantHeader, StatTile, Toggle } from '../../components/merchantUi';
import { MerchantOrder } from '../../lib/types';

interface DayStats {
  orders: number;
  sales: number;
  earnings: number;
  outOfStock: number;
}

const EMPTY_STATS: DayStats = { orders: 0, sales: 0, earnings: 0, outOfStock: 0 };

export default function MerchantDashboardScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { shopId, shop, setShopOpen, refreshShop } = useMerchant();

  const [stats, setStats] = useState<DayStats>(EMPTY_STATS);
  const [pending, setPending] = useState<MerchantOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    // Today's trading figures, the queue that needs a decision, and the
    // out-of-stock count all come from three cheap queries rather than one
    // big join — each screen section can then fail independently.
    const [todayRes, pendingRes, stockRes] = await Promise.all([
      supabase
        .from('orders')
        .select('id, status, total_amount, goods_total, commission_amount')
        .eq('shop_id', shopId)
        .gte('created_at', startOfToday()),
      supabase
        .from('orders')
        .select('id, status, goods_total, delivery_fee, commission_amount, commission_rate_snapshot, total_amount, created_at, order_items(quantity, product_name_snapshot)')
        .eq('shop_id', shopId)
        .eq('status', 'placed')
        .order('created_at', { ascending: true }),
      supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('shop_id', shopId)
        .eq('is_available', false),
    ]);

    if (todayRes.error) console.error('[Dashboard] today query failed:', todayRes.error.message);
    if (pendingRes.error) console.error('[Dashboard] pending query failed:', pendingRes.error.message);

    const today = (todayRes.data ?? []) as {
      status: string; total_amount: number; goods_total: number; commission_amount: number;
    }[];
    const billable = today.filter((o) => o.status !== 'cancelled');

    setStats({
      orders: billable.length,
      // goods_total, not total_amount: total_amount includes the delivery fee,
      // which is collected for the rider and was never the shop's money. Using
      // it here overstated the day by the fee on every order and contradicted
      // the payout figure shown beside it.
      sales: billable.reduce((sum, o) => sum + Number(o.goods_total ?? 0), 0),
      // Only delivered orders have actually earned anything — an accepted
      // order can still be cancelled, so counting it would overstate the day.
      earnings: today
        .filter((o) => o.status === 'delivered')
        .reduce((sum, o) => sum + payoutOf(o), 0),
      outOfStock: stockRes.count ?? 0,
    });

    setPending((pendingRes.data ?? []) as MerchantOrder[]);
  }, [shopId]);

  useEffect(() => {
    // A new order has to land on this screen without the owner touching
    // anything — the phone is usually sitting on the counter. The initial
    // fetch is left to the focus effect below so a mount doesn't fire the
    // same three queries twice.
    const channel = supabase
      .channel(`merchant-dash-${shopId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `shop_id=eq.${shopId}` },
        () => { load(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [shopId, load]);

  // Runs on first mount and every time the tab is returned to — so coming
  // back from the catalogue after restocking refreshes the out-of-stock
  // badge straight away.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        await Promise.all([load(), refreshShop()]);
        setLoading(false);
      })();
    }, [load, refreshShop])
  );

  const accept = async (orderId: string) => {
    setBusyId(orderId);
    const error = await setOrderStatus(orderId, 'confirmed');
    if (error) Alert.alert(t('orderFailed'), error);
    await load();
    setBusyId(null);
  };

  const reject = (orderId: string) => {
    Alert.alert(t('mRejectConfirm'), t('mRejectConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('rejectOrder'),
        style: 'destructive',
        onPress: async () => {
          setBusyId(orderId);
          const error = await setOrderStatus(orderId, 'cancelled');
          if (error) Alert.alert(t('orderFailed'), error);
          await load();
          setBusyId(null);
        },
      },
    ]);
  };

  if (loading) return <LoadingView />;

  const isOpen = shop?.is_open ?? false;

  const quickActions: { key: string; icon: IconName; labelKey: TranslationKey; onPress: () => void }[] = [
    { key: 'orders', icon: 'navOrders', labelKey: 'mViewOrders', onPress: () => navigation.navigate('MOrders') },
    { key: 'catalogue', icon: 'clipboard', labelKey: 'mEditCatalogue', onPress: () => navigation.navigate('MCatalogue') },
    { key: 'earnings', icon: 'chart', labelKey: 'mViewEarnings', onPress: () => navigation.navigate('MEarnings') },
    // The two counter tools. They sit in the grid rather than behind a menu
    // because both are reached mid-transaction, with a customer waiting.
    { key: 'schedule', icon: 'clock', labelKey: 'mScheduleLink', onPress: () => navigation.navigate('MerchantSchedule') },
    { key: 'calendar', icon: 'calendar', labelKey: 'mViewCalendar', onPress: () => navigation.navigate('MerchantCalendar') },
    { key: 'calculator', icon: 'calculator', labelKey: 'mOpenCalculator', onPress: () => navigation.navigate('MerchantCalculator') },
    { key: 'add', icon: 'plus', labelKey: 'mAddProduct', onPress: () => navigation.navigate('MerchantProductEdit', { shopId }) },
  ];

  return (
    <View style={s.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.green900}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([load(), refreshShop()]);
              setRefreshing(false);
            }}
          />
        }
      >
        <MerchantHeader eyebrow={t('mGreeting')} title={shop?.name ?? ''}>
          {/* Open / closed is the single most consequential switch a shop
              owner has, so it sits in the header rather than buried in a
              settings screen. */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setShopOpen(!isOpen)}
            style={s.openCard}
          >
            <View style={[s.openDot, { backgroundColor: isOpen ? colors.yellow : colors.onDarkMuted }]}>
              <Icon name="power" size={18} color={colors.onAccent} />
            </View>
            <View style={s.openText}>
              <Text style={s.openTitle}>{isOpen ? t('mShopOpen') : t('mShopClosed')}</Text>
              <Text style={s.openSub} numberOfLines={2}>
                {isOpen ? t('mShopOpenSub') : t('mShopClosedSub')}
              </Text>
            </View>
            <Toggle value={isOpen} onValueChange={setShopOpen} />
          </TouchableOpacity>
        </MerchantHeader>

        {/* -------- Today at a glance -------- */}
        <View style={s.statRow}>
          <StatTile icon="navOrders" value={String(stats.orders)} label={t('mTodayOrders')} />
          <StatTile icon="bag" value={money(stats.sales)} label={t('mTodaySales')} />
          <StatTile icon="rupee" value={money(stats.earnings)} label={t('mTodayEarnings')} />
        </View>

        {/* -------- Out of stock nudge -------- */}
        {stats.outOfStock > 0 ? (
          <TouchableOpacity
            activeOpacity={0.88}
            style={s.alertCard}
            onPress={() => navigation.navigate('MCatalogue', { filter: 'out' })}
          >
            <View style={s.alertIcon}>
              <Icon name="alert" size={21} color={colors.warn} />
            </View>
            <View style={s.alertText}>
              <Text style={s.alertTitle}>
                {stats.outOfStock} {t('mOutOfStockAlert')}
              </Text>
              <Text style={s.alertSub}>{t('mOutOfStockAlertSub')}</Text>
            </View>
            <Text style={s.alertAction}>{t('mFixNow')}</Text>
          </TouchableOpacity>
        ) : null}

        {/* -------- Needs action -------- */}
        <View style={s.sectionRow}>
          <Text style={s.sectionTitle}>{t('mNeedsAction')}</Text>
          {pending.length > 0 ? <Pill label={String(pending.length)} tone="warn" /> : null}
        </View>

        {pending.length === 0 ? (
          <Card style={s.calmCard}>
            <View style={s.calmIcon}>
              <Icon name="checkCircle" size={23} color={colors.green900} />
            </View>
            <View style={s.calmText}>
              <Text style={s.calmTitle}>{t('mAllCaughtUp')}</Text>
              <Text style={s.calmSub}>{t('mAllCaughtUpSub')}</Text>
            </View>
          </Card>
        ) : (
          <View style={s.pendingList}>
            {pending.slice(0, 4).map((order) => {
              const itemCount = (order.order_items ?? []).reduce((sum, i) => sum + i.quantity, 0);
              const busy = busyId === order.id;

              return (
                <Card key={order.id} style={s.pendingCard}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={s.pendingTop}
                    onPress={() => navigation.navigate('MerchantOrderDetail', { orderId: order.id })}
                  >
                    <View style={s.pendingIcon}>
                      <Icon name="bag" size={21} color={colors.green900} />
                    </View>
                    <View style={s.pendingInfo}>
                      <Text style={s.pendingId}>#{order.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={s.pendingMeta}>
                        {itemCount} {itemCount === 1 ? t('itemWord') : t('itemsWord')} · {money(order.total_amount)}
                      </Text>
                    </View>
                    <Icon name="chevronRight" size={18} color={colors.faint} />
                  </TouchableOpacity>

                  <View style={s.pendingActions}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={busy}
                      style={[s.actionBtn, s.rejectBtn, busy && s.busy]}
                      onPress={() => reject(order.id)}
                    >
                      <Text style={s.rejectText}>{t('rejectOrder')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={busy}
                      style={[s.actionBtn, s.acceptBtn, busy && s.busy]}
                      onPress={() => accept(order.id)}
                    >
                      <Icon name="check" size={18} color={colors.onDark} />
                      <Text style={s.acceptText}>{t('acceptOrder')}</Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              );
            })}

            {pending.length > 4 ? (
              <TouchableOpacity style={s.moreLink} onPress={() => navigation.navigate('MOrders')}>
                <Text style={s.moreLinkText}>
                  +{pending.length - 4} · {t('mViewOrders')}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {/* -------- Quick actions -------- */}
        <Text style={[s.sectionTitle, s.sectionSolo]}>{t('mQuickActions')}</Text>
        <View style={s.grid}>
          {quickActions.map((action) => (
            <TouchableOpacity
              key={action.key}
              activeOpacity={0.85}
              style={s.gridTile}
              onPress={action.onPress}
            >
              <View style={s.gridIcon}>
                <Icon name={action.icon} size={23} color={colors.green900} />
              </View>
              <Text style={s.gridLabel}>{t(action.labelKey)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: spacing.xxxl },

  // Open / closed
  openCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.onDarkSurface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.onDarkBorder,
    padding: spacing.md + 2, marginTop: spacing.lg,
  },
  openDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  openText: { flex: 1 },
  openTitle: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  openSub: { fontSize: 11, color: colors.onDarkMuted, marginTop: 2, lineHeight: 15, fontFamily: 'Figtree-Medium' },

  // Stats
  statRow: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.lg, marginTop: spacing.lg,
  },

  // Out of stock alert
  alertCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.warnBg, borderRadius: radius.lg,
    marginHorizontal: spacing.lg, marginTop: spacing.lg, padding: spacing.lg,
  },
  alertIcon: {
    width: 36, height: 36, borderRadius: radius.md, backgroundColor: 'rgba(245,181,44,0.16)',
    alignItems: 'center', justifyContent: 'center',
  },
  alertText: { flex: 1 },
  alertTitle: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.warn },
  alertSub: { fontSize: 11.5, color: colors.warn, marginTop: 2, lineHeight: 16, fontFamily: 'Figtree-Medium' },
  alertAction: { fontSize: 12, fontFamily: 'Figtree-ExtraBold', color: colors.warn, textDecorationLine: 'underline' },

  // Sections
  sectionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  sectionTitle: { ...typo.h3, color: colors.ink },
  sectionSolo: { marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.md },

  // Pending orders
  calmCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg,
  },
  calmIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  calmText: { flex: 1 },
  calmTitle: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  calmSub: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },

  pendingList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  pendingCard: { gap: spacing.md },
  pendingTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pendingIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.warnBg,
    alignItems: 'center', justifyContent: 'center',
  },
  pendingInfo: { flex: 1 },
  pendingId: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.ink, letterSpacing: 0.3 },
  pendingMeta: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },

  pendingActions: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: radius.md,
  },
  acceptBtn: { backgroundColor: colors.greenFill, borderWidth: 1, borderColor: colors.green900 },
  acceptText: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  rejectBtn: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.danger },
  rejectText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.danger },
  busy: { opacity: 0.5 },

  moreLink: { alignSelf: 'center', paddingVertical: spacing.sm },
  moreLinkText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },

  // Quick actions
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.lg, gap: spacing.md },
  gridTile: {
    width: '47.6%', flexGrow: 1,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line,
    padding: spacing.lg, gap: spacing.md, ...shadow.card,
  },
  gridIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  gridLabel: { fontSize: 13, fontFamily: 'Figtree-Bold', color: colors.ink },
});
