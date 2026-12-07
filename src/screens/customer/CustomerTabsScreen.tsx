import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useCart } from '../../lib/CartContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { colors, spacing } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';
import { LiveOrderBar, useLiveOrder, LIVE_BAR_HEIGHT, LiveOrder } from '../../components/LiveOrderBar';

import HomeScreen from './HomeScreen';
import SearchScreen from './SearchScreen';
import CartScreen from './CartScreen';
import OrderHistoryScreen from './OrderHistoryScreen';
import AccountScreen from './AccountScreen';

const Tab = createBottomTabNavigator();

// Home used to draw a bottom bar of its own where "Categories" and "Account"
// were plain <View>s that did nothing — it looked like navigation but only two
// of the five buttons worked, and it vanished the moment you left Home. This
// is that bar made real: one navigator, five live destinations, persistent
// across the whole customer app.
//
// It floats over the content rather than sitting in the layout flow, which is
// why every tab screen reserves theme.layout.tabBarSpace at the bottom of its
// scroll. The active tab expands into a labelled pill and the others collapse
// to icons, so the bar stays legible without five labels competing for room.
const TABS: { name: string; icon: IconName; labelKey: TranslationKey }[] = [
  { name: 'CHome', icon: 'navHome', labelKey: 'navHome' },
  { name: 'CSearch', icon: 'search', labelKey: 'navSearch' },
  { name: 'CCart', icon: 'navCart', labelKey: 'navCart' },
  { name: 'COrders', icon: 'navOrders', labelKey: 'navOrders' },
  { name: 'CAccount', icon: 'navAccount', labelKey: 'navAccount' },
];

function CustomerTabBar({
  state, navigation, liveOrder,
}: BottomTabBarProps & { liveOrder: LiveOrder | null }) {
  const { t } = useLanguage();
  const { count } = useCart();

  return (
    <View style={s.host} pointerEvents="box-none">
      {liveOrder ? (
        <LiveOrderBar
          order={liveOrder}
          // The tab navigator is nested inside the root stack, so the route
          // is pushed on the parent — navigating on this navigator would
          // look for an "OrderTracking" tab that does not exist.
          onPress={() => navigation.getParent()?.navigate('OrderTracking', { orderId: liveOrder.id })}
        />
      ) : null}
      <View style={s.bar}>
        {state.routes.map((route, index) => {
          const meta = TABS.find((tab) => tab.name === route.name);
          if (!meta) return null;

          const focused = state.index === index;
          const showBadge = route.name === 'CCart' && count > 0;

          return (
            <TouchableOpacity
              key={route.key}
              activeOpacity={0.8}
              style={[s.item, focused && s.itemActive]}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress', target: route.key, canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
            >
              <View>
                <Icon
                  name={meta.icon}
                  size={24}
                  // `muted` on the bar's surface is around 3:1 — legible in a
                  // screenshot, not on a phone held at arm's length in a
                  // market. `body` is the same grey family a step brighter,
                  // so the four inactive tabs stay quiet without vanishing.
                  color={focused ? colors.onAccent : colors.body}
                />
                {showBadge ? (
                  <View style={[s.badge, focused && s.badgeOnActive]}>
                    <Text style={[s.badgeText, focused && s.badgeTextOnActive]}>
                      {count > 9 ? '9+' : count}
                    </Text>
                  </View>
                ) : null}
              </View>

              {focused ? (
                <Text style={s.labelActive} numberOfLines={1}>
                  {t(meta.labelKey)}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function CustomerTabsScreen() {
  const liveOrder = useLiveOrder();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        // Every tab screen already reserves theme.layout.tabBarSpace for the
        // floating bar. The live strip is the one thing that can appear or
        // disappear underneath them at runtime, and a static constant cannot
        // follow that — so the scene itself gives up the extra height while a
        // strip is showing. Without this the strip covers the last row of
        // whatever is scrolled to the bottom, which is worst precisely on the
        // Cart and Orders screens a customer with a live order is most likely
        // to be looking at.
        sceneStyle: {
          backgroundColor: colors.bg,
          paddingBottom: liveOrder ? LIVE_BAR_HEIGHT : 0,
        },
      }}
      tabBar={(props) => <CustomerTabBar {...props} liveOrder={liveOrder} />}
    >
      <Tab.Screen name="CHome" component={HomeScreen} />
      <Tab.Screen name="CSearch" component={SearchScreen} />
      <Tab.Screen name="CCart" component={CartScreen} />
      <Tab.Screen name="COrders" component={OrderHistoryScreen} />
      <Tab.Screen name="CAccount" component={AccountScreen} />
    </Tab.Navigator>
  );
}

const s = StyleSheet.create({
  // box-none so taps that miss the pill still reach the content behind it.
  host: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: spacing.lg, paddingBottom: 18,
  },
  bar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 26,
    borderWidth: 1, borderColor: colors.line,
    paddingHorizontal: 6, paddingVertical: 7,
    // A real shadow: the bar has to read as floating above the content rather
    // than as a strip glued to the bottom of the page.
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }, elevation: 14,
  },
  item: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    // 24px glyph + 13 top + 13 bottom = 50: over the 44dp floor without a
    // hitSlop, which would not work here anyway — five items share one row,
    // so slop on any of them steals taps from its neighbours.
    gap: 6, paddingVertical: 13, borderRadius: 20,
  },
  itemActive: { backgroundColor: colors.green900, flex: 1.55 },
  // flexShrink, because Yoga defaults it to 0 where the web defaults it to 1.
  // Without it the label does not truncate under pressure, it overflows — and
  // at a 1.3× accessibility font scale on a 320dp phone the active tab's text
  // would render straight over the icon of the tab beside it.
  labelActive: { flexShrink: 1, fontSize: 11.5, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },

  badge: {
    position: 'absolute', top: -6, right: -9,
    minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.yellow,
    alignItems: 'center', justifyContent: 'center',
  },
  badgeOnActive: { backgroundColor: colors.onAccent },
  badgeText: { fontSize: 9.5, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
  badgeTextOnActive: { color: colors.yellow },
});
