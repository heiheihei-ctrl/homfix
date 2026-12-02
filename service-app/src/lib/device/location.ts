import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

// Keep location paused until the domestic provider is connected.
export const LOCATION_ENABLED = false;

export interface CheckinFix {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  address?: string;
  mocked: boolean;
}

export type LocateResult =
  | { ok: true; fix: CheckinFix }
  | { ok: false; reason: 'denied' | 'unavailable' };

/**
 * One-shot fix for on-site check-in. Prefers a fresh fix over the last known one
 * because the check-in is evidence of being on site; a stale cached fix would defeat it.
 */
export async function locateForCheckin(): Promise<LocateResult> {
  if (!LOCATION_ENABLED) return { ok: false, reason: 'unavailable' };
  try {
    const current = await Location.getForegroundPermissionsAsync();
    const permission = current.granted
      ? current
      : await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { ok: false, reason: 'denied' };

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const fix: CheckinFix = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      mocked: Boolean(position.mocked),
    };

    if (Platform.OS !== 'web') {
      const [address] = await Location.reverseGeocodeAsync(fix).catch(() => []);
      if (address) {
        fix.address = [address.streetNumber, address.street, address.city]
          .filter(Boolean)
          .join(' ');
      }
    }

    return { ok: true, fix };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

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
