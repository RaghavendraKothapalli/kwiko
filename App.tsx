import React, { useEffect, useRef, useState } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { CartProvider } from './src/lib/CartContext';
import { LanguageProvider } from './src/lib/LanguageContext';
import { AuthProvider } from './src/lib/AuthContext';
import { ToastProvider } from './src/components/Toast';
import { colors } from './src/lib/theme';
import { configureForegroundNotificationHandler } from './src/lib/notifications';
import SplashScreen from './src/screens/SplashScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';

import RoleSelectScreen from './src/screens/RoleSelectScreen';
import LoginScreen from './src/screens/customer/LoginScreen';
import CustomerTabsScreen from './src/screens/customer/CustomerTabsScreen';
import ShopListScreen from './src/screens/customer/ShopListScreen';
import ShopCatalogueScreen from './src/screens/customer/ShopCatalogueScreen';
import CategoryScreen from './src/screens/customer/CategoryScreen';
import CheckoutScreen from './src/screens/customer/CheckoutScreen';
import OrderTrackingScreen from './src/screens/customer/OrderTrackingScreen';
import OrderHistoryScreen from './src/screens/customer/OrderHistoryScreen';
import ProfileEditScreen from './src/screens/customer/ProfileEditScreen';
import AddressListScreen from './src/screens/customer/AddressListScreen';
import AddressEditScreen from './src/screens/customer/AddressEditScreen';
import RateOrderScreen from './src/screens/customer/RateOrderScreen';
import MerchantShopScreen from './src/screens/merchant/MerchantShopScreen';
import MerchantOrderDetailScreen from './src/screens/merchant/MerchantOrderDetailScreen';
import MerchantProductEditScreen from './src/screens/merchant/MerchantProductEditScreen';

const Stack = createNativeStackNavigator();

// A ref rather than a hook because notification taps arrive from a listener
// registered once at the top of the tree, outside any screen's own
// navigation prop.
// Untyped on purpose, matching every screen in this app: none of them type
// their `navigation` prop either (every screen component takes `{navigation}:
// any`), because there is no RootStackParamList defined anywhere to type it
// against. Typing just this one ref strictly would not catch more real
// mistakes — it would just be the one call in the codebase fighting a type
// the rest of the app never opted into.
export const navigationRef = createNavigationContainerRef<any>();

// What a tapped push actually opens. Mirrors the routing a tap inside the
// in-app Notifications screen does (src/screens/NotificationsScreen.tsx),
// except this one has the full `data` payload the push carried (the in-app
// screen only has what notification_log stores, which is why restock there
// needs an extra lookup and this one does not).
//
// order_stuck does not distinguish which side sent it — a customer's and a
// shop's copies of the same event carry the same order_id — so both land on
// OrderTracking. That is correct for the customer's copy and merely
// harmless for the rare case of a merchant tapping their own copy on a
// device that also happens to be signed in as a customer.
function navigateFromNotificationData(data: any) {
  if (!data || !navigationRef.isReady()) return;
  switch (data.type) {
    case 'order_status':
    case 'order_stuck':
      if (data.order_id) navigationRef.navigate('OrderTracking', { orderId: data.order_id });
      break;
    case 'feedback_request':
      navigationRef.navigate('OrderHistory');
      break;
    case 'restock':
      if (data.shop_id) navigationRef.navigate('ShopCatalogue', { shopId: data.shop_id });
      break;
    case 'cart_reminder':
      navigationRef.navigate('Home', { screen: 'CCart' });
      break;
    case 'engagement':
      navigationRef.navigate('Home');
      break;
    default:
      break;
  }
}

// Deep-link config for shop QR codes: kwiko://shop/<shopId> opens the app
// straight to that shop's catalogue. If the app isn't installed, this link
// should point at a small web landing page that redirects to the store and
// remembers the shopId for after install (deferred deep linking) — set that
// up once you're printing QR codes for real shops.
const linking = {
  prefixes: ['kwiko://', 'kovvurdelivery://'],
  config: {
    screens: {
      ShopCatalogue: 'shop/:shopId',
      Category: 'category/:category',
    },
  },
};

// Individual screens set their own translated titles via navigation.setOptions,
// so switching language updates the header without remounting the navigator.
export default function App() {
  // The splash is a curtain, not a gate: the navigator mounts and starts
  // fetching underneath it straight away, and this just covers the first
  // paint so the app opens on branding instead of on an empty screen.
  const [splashDone, setSplashDone] = useState(false);
  const pendingNotifData = useRef<any>(null);

  useEffect(() => {
    configureForegroundNotificationHandler();

    // A tap while the app is running (foreground, background, or killed-but-
    // resumed through the OS).
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      navigateFromNotificationData(response.notification.request.content.data);
    });

    // A cold start caused BY tapping a notification: the listener above was
    // not registered yet when that tap happened, so it never fires for this
    // case — this is what catches it, once, on launch.
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response) return;
      const data = response.notification.request.content.data;
      if (navigationRef.isReady()) navigateFromNotificationData(data);
      else pendingNotifData.current = data;
    });

    return () => sub.remove();
  }, []);

  return (
    <LanguageProvider>
      <AuthProvider>
        <CartProvider>
          <ToastProvider>
            <StatusBar style="light" />
            <NavigationContainer
              ref={navigationRef}
              linking={linking}
              onReady={() => {
                if (pendingNotifData.current) {
                  navigateFromNotificationData(pendingNotifData.current);
                  pendingNotifData.current = null;
                }
              }}
            >
              <Stack.Navigator
                screenOptions={{
                  headerStyle: { backgroundColor: colors.surface },
                  headerTintColor: colors.green900,
                  headerTitleStyle: { color: colors.ink, fontWeight: '800', fontSize: 17 },
                  headerShadowVisible: false,
                  contentStyle: { backgroundColor: colors.bg },
                }}
              >
                <Stack.Screen name="RoleSelect" component={RoleSelectScreen} options={{ headerShown: false }} />
                <Stack.Screen name="CustomerLogin" component={LoginScreen} options={{ headerShown: false }} />

                {/* The customer app proper: a five-tab shell (home, search,
                    cart, orders, account). Still named "Home" so every
                    existing navigate/replace('Home') call keeps working. */}
                <Stack.Screen name="Home" component={CustomerTabsScreen} options={{ headerShown: false }} />

                {/* Screens that push above the tabs. These draw their own
                    green header, so the native one is turned off. */}
                <Stack.Screen name="ShopList" component={ShopListScreen} options={{ headerShown: false }} />
                <Stack.Screen name="Category" component={CategoryScreen} options={{ headerShown: false }} />
                <Stack.Screen name="ShopCatalogue" component={ShopCatalogueScreen} options={{ headerShown: false }} />
                <Stack.Screen name="Checkout" component={CheckoutScreen} />
                <Stack.Screen name="OrderTracking" component={OrderTrackingScreen} />
                <Stack.Screen name="OrderHistory" component={OrderHistoryScreen} options={{ headerShown: false }} />
                <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} options={{ headerShown: false }} />
                <Stack.Screen name="AddressList" component={AddressListScreen} options={{ headerShown: false }} />
                <Stack.Screen name="AddressEdit" component={AddressEditScreen} options={{ headerShown: false }} />
                <Stack.Screen name="RateOrder" component={RateOrderScreen} options={{ headerShown: false }} />
                <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: false }} />

                {/* Merchant side: a tabbed app of its own (dashboard, orders,
                    catalogue, earnings) plus the screens that push above it. */}
                <Stack.Screen name="MerchantShop" component={MerchantShopScreen} options={{ headerShown: false }} />
                <Stack.Screen name="MerchantOrderDetail" component={MerchantOrderDetailScreen} />
                <Stack.Screen name="MerchantProductEdit" component={MerchantProductEditScreen} />
              </Stack.Navigator>
            </NavigationContainer>
            {splashDone ? null : <SplashScreen onDone={() => setSplashDone(true)} />}
          </ToastProvider>
        </CartProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
