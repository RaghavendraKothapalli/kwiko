import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MerchantProvider, useMerchant } from '../../lib/MerchantContext';
import MerchantSettingsScreen from './MerchantSettingsScreen';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { colors, radius, spacing } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';
import { EmptyState, LoadingView } from '../../components/ui';

import MerchantDashboardScreen from './MerchantDashboardScreen';
import MerchantOrdersScreen from './MerchantOrdersScreen';
import MerchantCatalogueScreen from './MerchantCatalogueScreen';
import MerchantEarningsScreen from './MerchantEarningsScreen';
import MerchantCalendarScreen from './MerchantCalendarScreen';
import MerchantScheduleScreen from './MerchantScheduleScreen';
import MerchantCalculatorScreen from './MerchantCalculatorScreen';

const Tab = createBottomTabNavigator();
const MerchantStack = createNativeStackNavigator();

// Route name → what the tab bar draws for it. Keeping this as data rather
// than four near-identical <Tab.Screen options> blocks means the custom tab
// bar below stays a single loop.
const TABS: { name: string; icon: IconName; labelKey: TranslationKey }[] = [
  { name: 'MDashboard', icon: 'gauge', labelKey: 'mTabDashboard' },
  { name: 'MOrders', icon: 'navOrders', labelKey: 'mTabOrders' },
  { name: 'MCatalogue', icon: 'clipboard', labelKey: 'mTabCatalogue' },
  { name: 'MEarnings', icon: 'rupee', labelKey: 'mTabEarnings' },
];

// A hand-built tab bar rather than the default one, so the merchant side
// matches the customer app's bottom nav exactly — same height, same type
// scale, same active colour.
function MerchantTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useLanguage();

  return (
    <View style={s.tabBar}>
      {state.routes.map((route, index) => {
        const meta = TABS.find((tab) => tab.name === route.name);
        if (!meta) return null;
        const focused = state.index === index;

        return (
          <TouchableOpacity
            key={route.key}
            activeOpacity={0.75}
            style={s.tabItem}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
          >
            <Icon name={meta.icon} size={23} color={focused ? colors.green900 : colors.faint} />
            <Text style={[s.tabLabel, focused && s.tabLabelActive]} numberOfLines={1}>
              {t(meta.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function MerchantShell({ navigation }: any) {
  const { loading, notFound, loadFailed, refreshShop } = useMerchant();
  const { t } = useLanguage();

  if (loading) return <LoadingView />;

  // Distinct from "not found", and the distinction is the whole point: this
  // one is worth retrying, and telling a merchant whose connection blinked
  // that their shop does not exist is both wrong and alarming.
  if (loadFailed) {
    return (
      <View style={s.notFound}>
        <EmptyState
          icon="alert"
          title={t('mShopLoadFailed')}
          subtitle={t('loadFailedSub')}
          actionLabel={t('retry')}
          // Wrapped, not passed bare: onPress hands the press event through as
          // the first argument, and refreshShop's first argument is its
          // options object.
          onAction={() => refreshShop()}
        />
      </View>
    );
  }

  if (notFound) {
    return (
      <View style={s.notFound}>
        <EmptyState
          icon="alert"
          title={t('mShopNotFound')}
          subtitle={t('mShopNotFoundSub')}
          actionLabel={t('cancel')}
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      tabBar={(props) => <MerchantTabBar {...props} />}
    >
      <Tab.Screen name="MDashboard" component={MerchantDashboardScreen} />
      <Tab.Screen name="MOrders" component={MerchantOrdersScreen} />
      <Tab.Screen name="MCatalogue" component={MerchantCatalogueScreen} />
      <Tab.Screen name="MEarnings" component={MerchantEarningsScreen} />
    </Tab.Navigator>
  );
}

// Settings sits in a stack *inside* MerchantProvider rather than on the root
// stack, for one concrete reason: it reads and writes the same shop object the
// four tabs read. Put it outside and it either crashes (no provider) or gets a
// second, separate copy of the shop — so renaming the shop there would leave
// every tab still showing the old name until the app was restarted.
function MerchantStackShell({ navigation }: any) {
  return (
    <MerchantStack.Navigator screenOptions={{ headerShown: false }}>
      <MerchantStack.Screen name="MerchantTabs">
        {() => <MerchantShell navigation={navigation} />}
      </MerchantStack.Screen>
      <MerchantStack.Screen name="MerchantSettings" component={MerchantSettingsScreen} />
      {/* Both of these read the shop — its commission rate, its orders — so
          they belong inside MerchantProvider for exactly the reason Settings
          does, one comment up. */}
      <MerchantStack.Screen name="MerchantCalendar" component={MerchantCalendarScreen} />
      {/* Reads the shop's slot_capacity to say how full each window is, so
          it needs MerchantProvider exactly as the two above do. */}
      <MerchantStack.Screen name="MerchantSchedule" component={MerchantScheduleScreen} />
      <MerchantStack.Screen name="MerchantCalculator" component={MerchantCalculatorScreen} />
    </MerchantStack.Navigator>
  );
}

export default function MerchantShopScreen({ route, navigation }: any) {
  const shopId: string = route?.params?.shopId ?? '';

  return (
    <MerchantProvider shopId={shopId}>
      <MerchantStackShell navigation={navigation} />
    </MerchantProvider>
  );
}

const s = StyleSheet.create({
  notFound: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 9,
    paddingBottom: 22,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 4, borderRadius: radius.md, paddingHorizontal: spacing.xs },
  tabLabel: { fontSize: 9.5, fontFamily: 'Figtree-SemiBold', color: colors.faint },
  tabLabelActive: { color: colors.green900, fontFamily: 'Figtree-ExtraBold' },
});
