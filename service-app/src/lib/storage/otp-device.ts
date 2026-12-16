import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, uuid } from 'expo';

const key = 'homfix.service-app.otpInstallation';
let installation: Promise<string> | undefined;
const INSTALLATION_ID_BYTES = 16;

function createInstallationId(): string {
  // HTTP LAN pages have getRandomValues but not the randomUUID used by Expo Web.
  if (Platform.OS === 'web' && typeof globalThis.crypto?.randomUUID !== 'function') {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(INSTALLATION_ID_BYTES));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return uuid.v4();
}

async function loadInstallation() {
  const saved = await AsyncStorage.getItem(key);
  if (saved) return saved;
  const id = createInstallationId();
  await AsyncStorage.setItem(key, id);
  return id;
}

// The identifier belongs to this installation and outlives sign-out.
export function otpDeviceId() {
  installation ??= loadInstallation().catch((error) => {
    installation = undefined;
    throw error;
  });
  return installation;
}
