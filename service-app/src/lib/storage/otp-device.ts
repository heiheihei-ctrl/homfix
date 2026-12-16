import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo';

const key = 'homfix.service-app.otpInstallation';
let installation: Promise<string> | undefined;

async function loadInstallation() {
  const saved = await AsyncStorage.getItem(key);
  if (saved) return saved;
  const id = uuid.v4();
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
