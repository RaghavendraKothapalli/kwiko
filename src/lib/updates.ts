import * as Updates from 'expo-updates';

// A JS-only fix pushed with `eas update` reaches an already-installed phone
// automatically — expo-updates checks in the background and applies the new
// bundle on the NEXT cold start by default. That is fine for most fixes, but
// it means a customer who has the app open right now, or who force-quit and
// reopened five seconds ago, is still one launch behind. For anything that
// matters same-day (a price fix, a broken button), waiting for whenever this
// customer's next cold start happens to be is not good enough.
//
// This does the check explicitly, before the splash curtain lifts, and
// applies + restarts immediately if something new is already there. It is
// deliberately time-boxed: a customer on a bad network should never watch a
// black screen because Kwiko's own update check hung.

const CHECK_TIMEOUT_MS = 2500;

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

/**
 * Checks for and applies a pending OTA update. Resolves `true` only when a
 * new bundle was actually fetched and is about to reload the app — the
 * caller should keep the splash curtain up a beat longer in that case rather
 * than painting the screen that is about to be torn down.
 *
 * Safe to call from Expo Go and from a dev-client build connected to Metro:
 * `Updates.isEnabled` is false in both, so this becomes a no-op immediately
 * rather than throwing. That is also why this can live unconditionally in
 * App.tsx instead of behind a `__DEV__` check — the SDK already knows when
 * it has nothing to do.
 */
export async function checkAndApplyUpdate(): Promise<boolean> {
  if (!Updates.isEnabled) return false;

  try {
    const result = await withTimeout(Updates.checkForUpdateAsync(), CHECK_TIMEOUT_MS);
    if (!result?.isAvailable) return false;

    const fetched = await withTimeout(Updates.fetchUpdateAsync(), CHECK_TIMEOUT_MS);
    if (!fetched?.isNew) return false;

    // Reload onto the new bundle. Fire-and-forget on purpose — this call
    // tears down the current JS context, so nothing after it will run.
    Updates.reloadAsync();
    return true;
  } catch (err) {
    // No network, no channel configured yet, Expo's update service briefly
    // down — none of these should ever be the reason Kwiko fails to open.
    // Whatever bundle is already on the device is a completely valid app;
    // the customer just waits one more cycle for the fix.
    console.warn('[updates] check failed, continuing on current bundle:', (err as Error).message);
    return false;
  }
}
