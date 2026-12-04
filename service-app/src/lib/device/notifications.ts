import { requireOptionalNativeModule } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

type NotificationsApi = typeof import('expo-notifications');
type Subscription = { remove: () => void };

/** New jobs and quote responses need to interrupt; use a high-importance channel. */
const ANDROID_JOBS_CHANNEL = 'jobs';

let apiPromise: Promise<NotificationsApi | null> | null = null;

function canLoadNotifications(): boolean {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return false;
  if (
    Platform.OS === 'android' &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    return false;
  }

  // Metro evaluates native notification dependencies before resolving the import.
  return Boolean(
    requireOptionalNativeModule('ExpoApplication') &&
    requireOptionalNativeModule('ExpoNotificationsHandlerModule') &&
    requireOptionalNativeModule('ExpoNotificationsEmitter'),
  );
}

function loadNotifications(): Promise<NotificationsApi | null> {
  if (!canLoadNotifications()) return Promise.resolve(null);
  apiPromise ??= import('expo-notifications')
    .then((notifications) =>
      typeof notifications.setNotificationHandler === 'function' ? notifications : null,
    )
    .catch((error: unknown) => {
      warn('module unavailable', error);
      return null;
    });
  return apiPromise;
}

function warn(what: string, error: unknown) {
  console.warn(`[notifications] ${what}:`, error);
}

export async function configureNotificationHandler(): Promise<void> {
  const Notifications = await loadNotifications();
  if (!Notifications) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch (error) {
    warn('handler setup failed', error);
  }
}

export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;

  const Notifications = await loadNotifications();
  if (!Notifications) return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_JOBS_CHANNEL, {
      name: 'New jobs & customer replies',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 300, 200, 300],
      sound: 'default',
      lightColor: '#2E8B57',
    });
  } catch (error) {
    warn('channel setup failed', error);
  }
}

export async function notificationsAllowed(): Promise<boolean> {
  const Notifications = await loadNotifications();
  if (!Notifications) return false;
  try {
    const settings = await Notifications.getPermissionsAsync();
    return (
      settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
    );
  } catch (error) {
    warn('permission check failed', error);
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const Notifications = await loadNotifications();
  if (!Notifications) return false;
  try {
    await ensureAndroidChannel();
    if (await notificationsAllowed()) return true;
    const result = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    return result.granted;
  } catch (error) {
    warn('permission request failed', error);
    return false;
  }
}

/** Requires a development build, a physical device and an EAS project id. */
export async function getPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  const Notifications = await loadNotifications();
  if (!Notifications) return null;
  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (error) {
    warn('push token unavailable', error);
    return null;
  }
}

export function addNotificationResponseListener(handler: (url: string) => void): () => void {
  let subscription: Subscription | null = null;
  let cancelled = false;

  void loadNotifications()
    .then((Notifications) => {
      if (!Notifications || cancelled) return;
      try {
        subscription = Notifications.addNotificationResponseReceivedListener((response) => {
          const url = response.notification.request.content.data?.url;
          if (typeof url === 'string') handler(url);
        });
      } catch (error) {
        warn('response listener failed', error);
      }
    })
    .catch(() => undefined);

  return () => {
    cancelled = true;
    subscription?.remove();
  };
}
