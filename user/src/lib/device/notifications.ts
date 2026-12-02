import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  IosAuthorizationStatus,
  addNotificationResponseReceivedListener,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setBadgeCountAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

const ANDROID_CHANNEL_ID = 'orders';
const ANDROID_CHANNEL_NAME = 'Order updates';

/** Foreground presentation behaviour. Call once at module scope in the root layout. */
export function configureNotificationHandler() {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: ANDROID_CHANNEL_NAME,
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#2E8B57',
  });
}

export async function notificationsAllowed(): Promise<boolean> {
  const settings = await getPermissionsAsync();
  return settings.granted || settings.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await ensureAndroidChannel();

  if (await notificationsAllowed()) return true;
  const result = await requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return result.granted;
}

/**
 * Expo push tokens need a development/production build (Android Expo Go cannot issue them),
 * a project id from the Expo config, and a physical device.
 */
export async function getPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) return null;

  try {
    const token = await getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch {
    return null;
  }
}

export async function registerForPushNotifications(): Promise<string | null> {
  const granted = await requestNotificationPermission();
  if (!granted) return null;
  return getPushToken();
}

export async function setBadgeCount(count: number) {
  if (Platform.OS === 'web') return;
  await setBadgeCountAsync(count).catch(() => undefined);
}

export function addNotificationResponseListener(handler: (url: string) => void): () => void {
  const subscription = addNotificationResponseReceivedListener((response) => {
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string') handler(url);
  });
  return () => subscription.remove();
}

export { ANDROID_CHANNEL_ID };
