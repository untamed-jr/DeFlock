import { PermissionsAndroid, Platform } from 'react-native';

/** Android 13: notifications need the runtime POST_NOTIFICATIONS permission from this API level. */
const POST_NOTIFICATIONS_MIN_API = 33;

/**
 * On Android 13 and later, asks for permission to show notifications if it hasn't been granted,
 * so the trip's foreground-service notification is visible. Without it the service still runs
 * and location still updates; only the notification is hidden.
 *
 * Fire and forget: returns at once, never throws, and nothing waits for or remembers the answer.
 * Call it once location permission has been settled, because Android drops a permission request
 * made while another one is showing. Does nothing on iOS and older Android.
 */
export function requestTripNotificationPermission(): void {
  if (Platform.OS !== 'android') return;
  if (typeof Platform.Version !== 'number' || Platform.Version < POST_NOTIFICATIONS_MIN_API) return;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  void (async () => {
    try {
      if (!(await PermissionsAndroid.check(permission))) {
        await PermissionsAndroid.request(permission);
      }
    } catch {
      // No activity to ask from (the app went to the background), or the platform refused:
      // the trip carries on either way.
    }
  })();
}
