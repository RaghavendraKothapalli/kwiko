import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { supabase } from './supabase';

// Everything the app needs to know about push notifications on the client
// side: asking for permission, getting the device its Expo push token,
// registering it against a customer or a shop, watching a sold-out product
// for restock, reading/writing how a customer or shop wants to be notified,
// and reading the history the in-app Notifications screen shows.
//
// IMPORTANT — this only WORKS from a development build, not Expo Go. Since
// Expo SDK 53, Expo Go cannot receive remote push at all. Every function
// here still runs safely inside Expo Go (permission requests degrade
// quietly, getExpoPushTokenAsync is simply never reached without a project
// id), it just never gets a working token until you build one. See
// KWIKO-008-NOTES.md.

// 'merchant' keys on a SHOP id, 'customer' and 'delivery' on the person's own
// row. Matches the check constraint on push_tokens — see 010_auth_roles.sql,
// which widened it when the delivery app arrived.
export type OwnerType = 'customer' | 'merchant' | 'delivery';

// This device's most recently registered Expo push token, kept in memory so
// logout can retire it. Not persisted — a cold app start re-registers (and
// re-learns this) before anyone could log out anyway.
let currentDeviceToken: string | null = null;

// One place to show a notification while the app is open in the foreground.
// Call this once, at app start (see App.tsx) — it is a global handler, not
// tied to any one screen.
export function configureForegroundNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Requests permission and registers this device's Expo push token against
 * the given owner. Safe to call every time the app opens — re-registering
 * the same token is a no-op upsert, not a duplicate.
 *
 * Returns `{ granted: false }` on a simulator/emulator, if permission is
 * refused, or before `npx eas init` has written a project id into app.json —
 * every one of those is a normal, expected state during development, not an
 * error worth surfacing loudly to the customer.
 */
export async function registerForPushNotifications(
  ownerType: OwnerType,
  ownerId: string | null
): Promise<{ granted: boolean; token: string | null }> {
  if (!ownerId) return { granted: false, token: null };

  if (!Device.isDevice) {
    console.warn('[notifications] push tokens require a physical device (simulators cannot get one)');
    return { granted: false, token: null };
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return { granted: false, token: null };
  }

  if (Platform.OS === 'android') {
    // SDK 53+ requires an explicit channel for a notification to look and
    // sound right on Android — without this it still arrives, just silently
    // and without the brand colour on the light.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Kwiko',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#FFC72C',
    });
  }

  const projectId =
    (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
  if (!projectId) {
    // Permission is granted, there is just nothing to register yet — this is
    // the normal state until `npx eas init` runs once (see the notes).
    console.warn('[notifications] no EAS project id yet — run `npx eas init` first');
    return { granted: true, token: null };
  }

  let tokenValue: string;
  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    tokenValue = tokenResponse.data;
  } catch (err) {
    console.error('[notifications] getExpoPushTokenAsync failed:', (err as Error).message);
    return { granted: true, token: null };
  }

  const { error } = await supabase.from('push_tokens').upsert(
    {
      owner_type: ownerType,
      owner_id: ownerId,
      token: tokenValue,
      platform: Platform.OS,
      device_name: Device.deviceName ?? null,
      is_active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_type,owner_id,token' }
  );
  if (error) {
    console.error('[notifications] push_tokens upsert failed:', error.message);
  }

  currentDeviceToken = tokenValue;
  return { granted: true, token: tokenValue };
}

/**
 * Deactivates THIS device's token for the given owner. Call it on logout —
 * without this, a phone that gets handed to a second customer keeps
 * delivering the first customer's pushes (including "tap to rate your
 * order", which deep-links straight into that order's detail screen) to
 * whoever is now signed in, because push_tokens keys on (owner, token) and
 * a logout never used to touch that row at all.
 *
 * Best-effort: if this device never actually got a token (no permission, no
 * EAS project id yet, Expo Go), there is nothing to deactivate and this is
 * a silent no-op — logout should never be blocked or slowed by it.
 */
export async function deactivateCurrentDeviceToken(
  ownerType: OwnerType,
  ownerId: string | null
): Promise<void> {
  if (!ownerId || !currentDeviceToken) return;
  const { error } = await supabase
    .from('push_tokens')
    .update({ is_active: false })
    .eq('owner_type', ownerType)
    .eq('owner_id', ownerId)
    .eq('token', currentDeviceToken);
  if (error) {
    console.error('[notifications] token deactivate failed:', error.message);
  }
  currentDeviceToken = null;
}

/**
 * "Notify me" on an out-of-stock product. A duplicate tap (already
 * watching) comes back as a unique-constraint error from the partial index
 * in 006_notifications.sql — that is a SUCCESS from the customer's point of
 * view (they are already on the list), not a failure.
 */
export async function subscribeToRestock(
  customerId: string | null,
  productId: string
): Promise<boolean> {
  if (!customerId) return false;
  const { error } = await supabase
    .from('stock_watchers')
    .insert({ customer_id: customerId, product_id: productId });
  if (error) {
    if ((error as { code?: string }).code === '23505') return true;
    console.error('[notifications] stock_watchers insert failed:', error.message);
    return false;
  }
  return true;
}

export interface NotificationPrefs {
  order_updates: boolean;
  cart_reminders: boolean;
  promotions: boolean;
  restock_alerts: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = {
  order_updates: true,
  cart_reminders: true,
  promotions: true,
  restock_alerts: true,
};

/** A missing row reads as "every default is on", matching what the two Edge
 *  Functions assume when they find no preference row either. */
export async function getNotificationPrefs(
  ownerType: OwnerType,
  ownerId: string | null
): Promise<NotificationPrefs> {
  if (!ownerId) return DEFAULT_PREFS;
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('order_updates, cart_reminders, promotions, restock_alerts')
    .eq('owner_type', ownerType)
    .eq('owner_id', ownerId)
    .maybeSingle();
  if (error) {
    console.error('[notifications] preferences read failed:', error.message);
    return DEFAULT_PREFS;
  }
  return data ? { ...DEFAULT_PREFS, ...data } : DEFAULT_PREFS;
}

export async function setNotificationPref(
  ownerType: OwnerType,
  ownerId: string | null,
  patch: Partial<NotificationPrefs>
): Promise<boolean> {
  if (!ownerId) return false;
  const { error } = await supabase
    .from('notification_preferences')
    .upsert(
      { owner_type: ownerType, owner_id: ownerId, ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'owner_type,owner_id' }
    );
  if (error) {
    console.error('[notifications] preferences write failed:', error.message);
    return false;
  }
  return true;
}

export interface NotificationLogRow {
  id: string;
  category: string;
  related_type: string | null;
  related_id: string | null;
  title: string;
  body: string;
  sent_at: string;
  read_at: string | null;
}

/** What the in-app Notifications screen reads. This exists independently of
 *  whether push actually arrived on the device — see push-send's own
 *  comments for why the log is written unconditionally. */
export async function fetchNotificationLog(
  ownerType: OwnerType,
  ownerId: string | null,
  limit = 50
): Promise<NotificationLogRow[]> {
  if (!ownerId) return [];
  const { data, error } = await supabase
    .from('notification_log')
    .select('id, category, related_type, related_id, title, body, sent_at, read_at')
    .eq('owner_type', ownerType)
    .eq('owner_id', ownerId)
    .order('sent_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.error('[notifications] log read failed:', error.message);
    return [];
  }
  return data ?? [];
}

/** Count for the bell badge. A dedicated count query rather than deriving it
 *  from fetchNotificationLog's limited page, so the badge stays accurate
 *  even past 50 unseen notifications. */
export async function fetchUnreadCount(ownerType: OwnerType, ownerId: string | null): Promise<number> {
  if (!ownerId) return 0;
  const { count, error } = await supabase
    .from('notification_log')
    .select('id', { count: 'exact', head: true })
    .eq('owner_type', ownerType)
    .eq('owner_id', ownerId)
    .is('read_at', null);
  if (error) {
    console.error('[notifications] unread count failed:', error.message);
    return 0;
  }
  return count ?? 0;
}

/** Marks every currently-unread row as read. Called when the Notifications
 *  screen is opened, not per-row — a notification list is read as a whole,
 *  the way a phone's own notification shade works. */
export async function markAllNotificationsRead(
  ownerType: OwnerType,
  ownerId: string | null
): Promise<void> {
  if (!ownerId) return;
  const { error } = await supabase
    .from('notification_log')
    .update({ read_at: new Date().toISOString() })
    .eq('owner_type', ownerType)
    .eq('owner_id', ownerId)
    .is('read_at', null);
  if (error) console.error('[notifications] mark-read failed:', error.message);
}
