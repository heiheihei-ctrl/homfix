import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

// Keep location paused until the domestic provider is connected.
export const LOCATION_ENABLED = false;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface NearestCenter<T> {
  center: T;
  distanceKm: number;
}

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;

export function distanceInKm(from: Coordinates, to: Coordinates): number {
  const dLat = (to.latitude - from.latitude) * DEG_TO_RAD;
  const dLon = (to.longitude - from.longitude) * DEG_TO_RAD;
  const lat1 = from.latitude * DEG_TO_RAD;
  const lat2 = to.latitude * DEG_TO_RAD;
  const a = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a)) * 10) / 10;
}

export function findNearestCenter<T extends Coordinates>(
  origin: Coordinates,
  centers: T[],
): NearestCenter<T> | null {
  if (centers.length === 0) return null;
  return centers.reduce<NearestCenter<T>>(
    (best, center) => {
      const distance = distanceInKm(origin, center);
      return distance < best.distanceKm ? { center, distanceKm: distance } : best;
    },
    { center: centers[0], distanceKm: distanceInKm(origin, centers[0]) },
  );
}

export async function getForegroundPermissionStatus() {
  if (!LOCATION_ENABLED) return { granted: false };
  return Location.getForegroundPermissionsAsync();
}

export async function requestForegroundPermission() {
  if (!LOCATION_ENABLED) return { granted: false };
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return current;
  return Location.requestForegroundPermissionsAsync();
}

export async function getCurrentCoordinates(): Promise<Coordinates | null> {
  try {
    const permission = await requestForegroundPermission();
    if (!permission.granted) return null;

    const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 120_000 });
    if (lastKnown) {
      return { latitude: lastKnown.coords.latitude, longitude: lastKnown.coords.longitude };
    }

    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return { latitude: current.coords.latitude, longitude: current.coords.longitude };
  } catch {
    return null;
  }
}

export async function reverseGeocodeCity(coords: Coordinates): Promise<string | null> {
  if (!LOCATION_ENABLED || Platform.OS === 'web') return null;
  try {
    const [address] = await Location.reverseGeocodeAsync(coords);
    return address?.city ?? address?.subregion ?? address?.region ?? null;
  } catch {
    return null;
  }
}

export function openSystemSettings() {
  return Linking.openSettings().catch(() => undefined);
}
