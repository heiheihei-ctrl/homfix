import { Linking, Platform } from 'react-native';

// Keep legacy navigation paused until the domestic provider is connected.
export const MAP_NAVIGATION_ENABLED = false;

export type MapTarget = {
  latitude: number;
  longitude: number;
  label?: string;
};

export type MapApp = 'google' | 'waze' | 'apple';

export const MAP_APP_LABEL_KEYS: Record<MapApp, 'map.googleMaps' | 'map.waze' | 'map.appleMaps'> = {
  google: 'map.googleMaps',
  waze: 'map.waze',
  apple: 'map.appleMaps',
};

function coordinates(target: MapTarget): string {
  return `${target.latitude},${target.longitude}`;
}

function nativeUrl(app: MapApp, target: MapTarget): string {
  const coords = coordinates(target);
  if (app === 'waze') return `waze://?ll=${coords}&navigate=yes`;
  if (app === 'apple') {
    const label = target.label ? `&q=${encodeURIComponent(target.label)}` : '';
    return `maps://?daddr=${coords}${label}`;
  }
  if (Platform.OS === 'ios') return `comgooglemaps://?daddr=${coords}&directionsmode=driving`;
  return `google.navigation:q=${coords}&mode=d`;
}

function webUrl(app: MapApp, target: MapTarget): string {
  const coords = coordinates(target);
  if (app === 'waze') return `https://waze.com/ul?ll=${coords}&navigate=yes`;
  if (app === 'apple') return `https://maps.apple.com/?daddr=${coords}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coords)}&travelmode=driving`;
}

/** Map apps offered in the picker. Apple Maps is only meaningful on iOS. */
export function mapAppsForPlatform(): MapApp[] {
  return Platform.OS === 'ios' ? ['apple', 'google', 'waze'] : ['google', 'waze'];
}

async function tryOpen(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens turn-by-turn navigation in Google Maps / Waze / Apple Maps.
 * iOS checks the scheme first (declared in LSApplicationQueriesSchemes); Android opens
 * the intent directly because package visibility rules make canOpenURL unreliable.
 * Falls back to the web version when the app is not installed.
 */
export async function openInMaps(target: MapTarget, app: MapApp = 'google'): Promise<boolean> {
  if (!MAP_NAVIGATION_ENABLED) return false;
  if (Platform.OS === 'web') return tryOpen(webUrl(app, target));

  const url = nativeUrl(app, target);
  if (Platform.OS === 'ios') {
    const canOpen = await Linking.canOpenURL(url).catch(() => false);
    if (canOpen && (await tryOpen(url))) return true;
    return tryOpen(webUrl(app, target));
  }

  if (await tryOpen(url)) return true;
  return tryOpen(webUrl(app, target));
}

export function openGoogleMaps(target: MapTarget) {
  return openInMaps(target, 'google');
}

export function openWaze(target: MapTarget) {
  return openInMaps(target, 'waze');
}

export function buildCallUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function buildWhatsAppUrl(phone: string, message?: string): string {
  const normalized = phone.replace(/[^\d]/g, '');
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${text}`;
}

export function openExternal(url: string) {
  return tryOpen(url);
}
