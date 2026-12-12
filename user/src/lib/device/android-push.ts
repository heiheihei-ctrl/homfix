import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { api } from '@/lib/api/client';

import { ensureAndroidChannel, notificationsAllowed, requestNotificationPermission } from './notifications';

const configured = Platform.OS === 'android' &&
  Constants.expoConfig?.extra?.androidPushEnabled === true;
const deviceEndpoint = '/notification-device';
let deviceId: string | undefined;
let registeredId: string | undefined;
let permissionRequested = false;
let pendingRegistration: Promise<unknown> = Promise.resolve();
let modulePromise: Promise<typeof import('jpush-react-native')['default']> | undefined;

function loadPush() {
  modulePromise ??= import('jpush-react-native').then(({ default: push }) => push);
  return modulePromise;
}

export async function unregisterAndroidPush() {
  if (!configured || !modulePromise) return;
  try {
    const push = await modulePromise;
    push.stopPush();
    await pendingRegistration;
    if (deviceId) {
      await api.delete(deviceEndpoint, { data: { registrationId: deviceId }, timeout: 2500 });
      deviceId = undefined;
      registeredId = undefined;
    }
  } catch {
    // Stopping the native channel also prevents delivery when the device is offline.
  }
}

export function startAndroidPush(onOpen: (target: string) => void) {
  if (!configured) return () => undefined;
  let active = true;
  let disconnect = () => {};
  void (async () => {
    const allowed = permissionRequested
      ? await notificationsAllowed()
      : await requestNotificationPermission();
    permissionRequested = true;
    if (!allowed || !active) return;
    await ensureAndroidChannel();
    const push = await loadPush();
    if (!active) return;
    const readId = () => push.getRegistrationID(({ registerID }) => {
      if (!active || !registerID) return;
      pendingRegistration = pendingRegistration.then(async () => {
        if (!active || registeredId === registerID) return;
        deviceId = registerID;
        try {
          await api.put(deviceEndpoint, { registrationId: registerID }, { timeout: 2500 });
          registeredId = registerID;
        } catch {
          // The next connection event can retry registration.
        }
      });
    });
    const onConnect = ({ connectEnable }: { connectEnable: boolean }) => {
      if (connectEnable) readId();
    };
    const onNotification: Parameters<typeof push.addNotificationListener>[0] = (event) => {
      const target = event.extras?.target;
      if (active && event.notificationEventType === 'notificationOpened' &&
          typeof target === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(target)) onOpen(target);
    };
    push.addConnectEventListener(onConnect);
    push.addNotificationListener(onNotification);
    disconnect = () => {
      push.removeListener(onConnect);
      push.removeListener(onNotification);
    };
    registeredId = undefined;
    push.init();
    push.resumePush();
    readId();
  })().catch(() => undefined);
  return () => {
    active = false;
    disconnect();
  };
}
