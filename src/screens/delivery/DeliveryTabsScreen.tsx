import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useDelivery } from '../../lib/DeliveryContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { colors, spacing, fonts } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';

import DeliveryJobsScreen from './DeliveryJobsScreen';
import DeliveryEarningsScreen from './DeliveryEarningsScreen';
import DeliveryAccountScreen from './DeliveryAccountScreen';

const Tab = createBottomTabNavigator();

// Three tabs, and deliberately not five.
//
// The customer app has five because a customer browses; a delivery partner
// does not browse. They are doing one of three things: working, checking what
// they have earned, or dealing with their own account. Every extra
// destination here is one more thing to mis-tap while wearing a helmet.
//
// The bar itself is the customer app's bar, down to the radius and the
// shadow. Two visual languages inside one APK would be two apps that happen
// to share an icon, and a partner who is also a customer — which most of them
// will be — should not have to re-learn the furniture.
const TABS: { name: string; icon: IconName; labelKey: TranslationKey }[] = [
  { name: 'DJobs', icon: 'bike', labelKey: 'dTabJobs' },
  { name: 'DEarnings', icon: 'wallet', labelKey: 'dTabEarnings' },
  { name: 'DAccount', icon: 'navAccount', labelKey: 'dTabAccount' },
];

function DeliveryTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useLanguage();
  const { currentJob } = useDelivery();

  return (
    <View style={s.host} pointerEvents="box-none">
      <View style={s.bar}>
        {state.routes.map((route, index) => {
          const meta = TABS.find((tab) => tab.name === route.name);
          if (!meta) return null;

          const focused = state.index === index;
          // A dot, not a count: there is only ever one job in hand, so a
          // number would always read "1" and say nothing a dot does not.
          const showDot = route.name === 'DJobs' && currentJob != null && !focused;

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
                <Icon name={meta.icon} size={24} color={focused ? colors.onAccent : colors.body} />
                {showDot ? <View style={s.dot} /> : null}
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

export default function DeliveryTabsScreen() {
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      tabBar={(props) => <DeliveryTabBar {...props} />}
    >
      <Tab.Screen name="DJobs" component={DeliveryJobsScreen} />
      <Tab.Screen name="DEarnings" component={DeliveryEarningsScreen} />
      <Tab.Screen name="DAccount" component={DeliveryAccountScreen} />
    </Tab.Navigator>
  );
}

const s = StyleSheet.create({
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
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }, elevation: 14,
  },
  item: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 13, borderRadius: 20,
  },
  itemActive: { backgroundColor: colors.green900, flex: 1.55 },
  labelActive: { flexShrink: 1, fontSize: 11.5, fontFamily: fonts.extrabold, color: colors.onAccent },

  dot: {
    position: 'absolute', top: -3, right: -5,
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: colors.yellow,
    borderWidth: 2, borderColor: colors.surface,
  },
});
