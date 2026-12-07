import React, { useEffect, useRef, useState } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import { checkAndApplyUpdate } from './src/lib/updates';
import { CartProvider } from './src/lib/CartContext';
import { DisplayProvider, DEFAULT_STEP_INDEX } from './src/lib/DisplayContext';
import { LanguageProvider } from './src/lib/LanguageContext';
import { AuthProvider, useAuth } from './src/lib/AuthContext';
import { DeliveryProvider } from './src/lib/DeliveryContext';
import { ToastProvider } from './src/components/Toast';
import { colors } from './src/lib/theme';
import { configureForegroundNotificationHandler } from './src/lib/notifications';
import SplashScreen from './src/screens/SplashScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import LegalScreen from './src/screens/LegalScreen';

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
import ApplyRoleScreen from './src/screens/customer/ApplyRoleScreen';
import MerchantShopScreen from './src/screens/merchant/MerchantShopScreen';
import MerchantOrderDetailScreen from './src/screens/merchant/MerchantOrderDetailScreen';
import MerchantProductEditScreen from './src/screens/merchant/MerchantProductEditScreen';
import DeliveryTabsScreen from './src/screens/delivery/DeliveryTabsScreen';

const Stack = createNativeStackNavigator();

export const navigationRef = createNavigationContainerRef<any>();

// What a tapped push opens. Wrapped in a try/catch now that the app renders
// one of four different navigators: a push that arrives while somebody is in
// the merchant app can name a route that only exists in the customer tree,
// and React Navigation throws on an unknown route rather than ignoring it.
// A notification tap doing nothing is a shrug; a notification tap crashing
// the app is a bug report.
function navigateFromNotificationData(data: any) {
  if (!data || !navigationRef.isReady()) return;
  try {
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
  } catch (e) {
    console.warn('[app] could not route notification tap:', e);
  }
}

const linking = {
  prefixes: ['kwiko://', 'kovvurdelivery://'],
  config: {
    screens: {
      ShopCatalogue: 'shop/:shopId',
      Category: 'category/:category',
    },
  },
};

const screenOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.green900,
  headerTitleStyle: { color: colors.ink, fontFamily: 'Figtree-ExtraBold', fontSize: 17 },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.bg },
} as const;

// ---------------------------------------------------------------------------
// The four trees
//
// WHY THIS IS CONDITIONAL RENDERING AND NOT navigate()
//
// The old app had one flat stack containing every screen for every role, and
// moved between them with replace('Home') and navigate('MerchantShop'). That
// works right up until it does not: the merchant screens were reachable from
// the customer app by name, a back gesture could land somebody on a login
// screen they were already past, and signing out left the previous role's
// screens sitting in the stack underneath.
//
// Rendering a different navigator per role fixes all three at once, and does
// something more useful besides: when the database's answer about who
// somebody is changes — you approve their shop, you suspend a partner — the
// tree underneath them is simply replaced. That is the entire "they open the
// app and they are a merchant" mechanism. There is no navigation call
// anywhere that performs it.
// ---------------------------------------------------------------------------

function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="CustomerLogin" component={LoginScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Legal" component={LegalScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

// Shown when somebody's role has changed, or the terms have been revised, and
// they have not accepted the version that now applies to them. It is the only
// screen in its navigator on purpose — there is nowhere else to go until they
// have read what they are agreeing to.
function TermsGateNavigator() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Legal"
        component={LegalScreen}
        options={{ headerShown: false }}
        initialParams={{ mustAccept: true }}
      />
    </Stack.Navigator>
  );
}

function CustomerNavigator() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Home" component={CustomerTabsScreen} options={{ headerShown: false }} />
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
      <Stack.Screen name="Apply" component={ApplyRoleScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Legal" component={LegalScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

function MerchantNavigator() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="MerchantShop" component={MerchantShopScreen} options={{ headerShown: false }} />
      <Stack.Screen name="MerchantOrderDetail" component={MerchantOrderDetailScreen} />
      <Stack.Screen name="MerchantProductEdit" component={MerchantProductEditScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Legal" component={LegalScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

function DeliveryNavigator() {
  return (
    // The provider sits here rather than at the root so its realtime
    // subscription and its location watcher only exist for somebody who is
    // actually a delivery partner. A customer should not be paying for a
    // channel subscription to a job queue they can never see.
    <DeliveryProvider>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="DeliveryHome" component={DeliveryTabsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Legal" component={LegalScreen} options={{ headerShown: false }} />
      </Stack.Navigator>
    </DeliveryProvider>
  );
}

function RootNavigator() {
  const { ready, session, role, termsCurrent } = useAuth();

  // Nothing is rendered until the stored session has been read and the role
  // resolved. Guessing here — showing the login screen for the half second it
  // takes — makes every cold start flash a sign-in page at somebody who is
  // already signed in.
  if (!ready) return null;
  if (!session) return <AuthNavigator />;
  if (!termsCurrent) return <TermsGateNavigator />;
  if (role === 'merchant') return <MerchantNavigator />;
  if (role === 'delivery') return <DeliveryNavigator />;
  return <CustomerNavigator />;
}

// Everything below the providers, so it can read `ready` off the auth context.
//
// The splash is a curtain, not a gate — the navigator mounts underneath it
// and starts fetching straight away. But it has to stay up until the stored
// session has been read, or a returning customer watches the app blink
// through an empty frame on its way to the screen they were already on.
function Shell({
  fontsSettled,
  updatesChecked,
}: {
  fontsSettled: boolean;
  updatesChecked: boolean;
}) {
  const { ready } = useAuth();
  const [splashDone, setSplashDone] = useState(false);
  const pendingNotifData = useRef<any>(null);

  useEffect(() => {
    configureForegroundNotificationHandler();

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      navigateFromNotificationData(response.notification.request.content.data);
    });

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response) return;
      const data = response.notification.request.content.data;
      if (navigationRef.isReady()) navigateFromNotificationData(data);
      else pendingNotifData.current = data;
    });

    return () => sub.remove();
  }, []);

  const curtainUp = splashDone && fontsSettled && updatesChecked && ready;

  return (
    <>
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
        <RootNavigator />
      </NavigationContainer>
      {curtainUp ? null : <SplashScreen onDone={() => setSplashDone(true)} />}
    </>
  );
}

export default function App() {
  const [textStep, setTextStep] = useState(DEFAULT_STEP_INDEX);

  const [fontsLoaded, fontError] = useFonts({
    'Figtree-Regular': require('./assets/fonts/Figtree-Regular.ttf'),
    'Figtree-Medium': require('./assets/fonts/Figtree-Medium.ttf'),
    'Figtree-SemiBold': require('./assets/fonts/Figtree-SemiBold.ttf'),
    'Figtree-Bold': require('./assets/fonts/Figtree-Bold.ttf'),
    'Figtree-ExtraBold': require('./assets/fonts/Figtree-ExtraBold.ttf'),
  });

  const fontsSettled = fontsLoaded || fontError != null;

  const [updatesChecked, setUpdatesChecked] = useState(false);
  useEffect(() => {
    checkAndApplyUpdate().finally(() => setUpdatesChecked(true));
  }, []);

  return (
    <LanguageProvider>
      <DisplayProvider stepIndex={textStep} setStepIndex={setTextStep}>
        <AuthProvider>
          <CartProvider>
            <ToastProvider>
              <Shell fontsSettled={fontsSettled} updatesChecked={updatesChecked} />
            </ToastProvider>
          </CartProvider>
        </AuthProvider>
      </DisplayProvider>
    </LanguageProvider>
  );
}
