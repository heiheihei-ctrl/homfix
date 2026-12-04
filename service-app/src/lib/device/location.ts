import * as Location from 'expo-location';
import { Linking } from 'react-native';

// Location is requested from explicit foreground actions.
export const LOCATION_ENABLED = true;

export async function locationPermissionGranted(): Promise<boolean> {
  if (!LOCATION_ENABLED) return false;
  try {
    const status = await Location.getForegroundPermissionsAsync();
    return status.granted;
  } catch {
    return false;
  }
}

export function openSystemSettings() {
  return Linking.openSettings().catch(() => undefined);
}
