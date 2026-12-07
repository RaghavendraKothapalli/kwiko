import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useLanguage } from '../lib/LanguageContext';
import { colors, radius, spacing, type as typo, layout } from '../lib/theme';
import { Icon, IconName } from '../components/Icon';
import { EmptyState, ScreenHeader, SkeletonList } from '../components/ui';
import {
  fetchNotificationLog, markAllNotificationsRead, NotificationLogRow, OwnerType,
} from '../lib/notifications';

// One screen for both apps: a customer opens it from the bell on their tab
// bar, a shop owner from the bell on their dashboard. Same table, same
// history shape, same reason to exist — the in-app record of what fired,
// which matters independently of whether the device could actually receive
// a push (mid-transition to a development build, this is the ONLY place any
// of it is visible at all — see KWIKO-008-NOTES.md).
//
// Navigated to with { ownerType, ownerId } in route.params. Read on open,
// not lazily — a notification list that still shows "3 unread" after you
// have already looked at it is worse than one with no badge at all.

const ICON_FOR: Record<string, IconName> = {
  order_status: 'checkCircle',
  feedback_request: 'star',
  restock: 'tag',
  cart_reminder: 'navCart',
  order_stuck: 'alert',
  engagement: 'gift',
};

function timeAgo(iso: string, t: (k: any) => string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.max(0, Math.floor(diffMs / 60000));
  if (min < 1) return t('justNow');
  if (min < 60) return `${min}${t('minutesShort')}`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}${t('hoursShort')}`;
  const day = Math.floor(hr / 24);
  return `${day}${t('daysShort')}`;
}

export default function NotificationsScreen({ route, navigation }: any) {
  const { t } = useLanguage();
  const ownerType: OwnerType = route?.params?.ownerType ?? 'customer';
  const ownerId: string | null = route?.params?.ownerId ?? null;

  const [rows, setRows] = useState<NotificationLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const data = await fetchNotificationLog(ownerType, ownerId, 80);
    setRows(data);
    // Marked read AFTER the fetch renders once — the screen the customer is
    // looking at right now is what "read" means, not a background flag flip
    // before they have seen a single row.
    markAllNotificationsRead(ownerType, ownerId);
  }, [ownerType, ownerId]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await load();
        setLoading(false);
      })();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Restock is the one category the log alone cannot route from — the log
  // keeps the product id (related_id) but not the shop it belongs to, so
  // that one extra lookup happens only on tap, never on every row render.
  const openRow = async (row: NotificationLogRow) => {
    switch (row.category) {
      case 'order_status':
      case 'order_stuck':
        if (row.related_id) {
          navigation.navigate(
            ownerType === 'merchant' ? 'MerchantOrderDetail' : 'OrderTracking',
            { orderId: row.related_id }
          );
        }
        return;
      case 'feedback_request':
        navigation.navigate('OrderHistory');
        return;
      case 'restock': {
        if (!row.related_id) return;
        const { data } = await supabase
          .from('products')
          .select('shop_id')
          .eq('id', row.related_id)
          .maybeSingle();
        if (data?.shop_id) navigation.navigate('ShopCatalogue', { shopId: data.shop_id });
        return;
      }
      case 'cart_reminder':
        navigation.navigate('Home', { screen: 'CCart' });
        return;
      default:
        return;
    }
  };

  if (loading) {
    return (
      <View style={s.container}>
        <ScreenHeader title={t('notifTitle')} onBack={() => navigation.goBack()} />
        <SkeletonList rows={5} style={s.skeletonPad} />
      </View>
    );
  }

  return (
    <View style={s.container}>
      <ScreenHeader title={t('notifTitle')} onBack={() => navigation.goBack()} />
      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        contentContainerStyle={rows.length === 0 ? s.emptyFill : s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green900} />}
        ListEmptyComponent={
          <EmptyState
            icon="bell"
            title={t('notifEmptyTitle')}
            subtitle={t('notifEmptySub')}
            style={s.tabPad}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.75} style={s.row} onPress={() => openRow(item)}>
            <View style={[s.iconWrap, !item.read_at && s.iconWrapUnread]}>
              <Icon name={ICON_FOR[item.category] ?? 'bell'} size={19} color={colors.green900} />
            </View>
            <View style={s.rowBody}>
              <Text style={s.rowTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={s.rowSub} numberOfLines={2}>{item.body}</Text>
            </View>
            <Text style={s.rowTime}>{timeAgo(item.sent_at, t)}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  tabPad: { paddingBottom: layout.tabBarSpace },
  skeletonPad: { padding: spacing.lg },
  list: { padding: spacing.lg, gap: spacing.sm },
  emptyFill: { flexGrow: 1 },

  row: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line,
    padding: spacing.md,
  },
  iconWrap: {
    width: 38, height: 38, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  // The one visible cue for "unseen" while the row is still on-screen this
  // one visit — a gold ring, gone the next time this list loads since
  // everything here was just marked read. yellowDeep, not goldLine: goldLine
  // is a hairline colour (0.45 alpha) built for 1px dividers, and measured at
  // 2.97:1 here — just under the 3:1 floor for a non-text indicator that is
  // actually meant to be seen. yellowDeep clears it at 5.4:1.
  iconWrapUnread: { borderWidth: 2, borderColor: colors.yellowDeep },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { ...typo.bodyStrong, color: colors.ink },
  rowSub: { ...typo.small, color: colors.muted, lineHeight: 17 },
  rowTime: { ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Regular', color: colors.faint, marginTop: 2 },
});
