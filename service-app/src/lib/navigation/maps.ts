import { Linking, Platform } from 'react-native';

// Keep legacy navigation paused until the domestic provider is connected.
export const MAP_NAVIGATION_ENABLED = false;

export interface MapTarget {
  latitude: number;
  longitude: number;
  label?: string;
}

export type MapApp = 'google' | 'waze' | 'apple';

export function mapAppsForPlatform(): MapApp[] {
  return Platform.OS === 'ios' ? ['apple', 'google', 'waze'] : ['google', 'waze'];
}

function coords(target: MapTarget): string {
  return `${target.latitude},${target.longitude}`;
}

function nativeUrl(app: MapApp, target: MapTarget): string {
  const point = coords(target);
  if (app === 'waze') return `waze://?ll=${point}&navigate=yes`;
  if (app === 'apple') {
    const label = target.label ? `&q=${encodeURIComponent(target.label)}` : '';
    return `maps://?daddr=${point}${label}`;
  }
  if (Platform.OS === 'ios') return `comgooglemaps://?daddr=${point}&directionsmode=driving`;
  return `google.navigation:q=${point}&mode=d`;
}

function webUrl(app: MapApp, target: MapTarget): string {
  const point = coords(target);
  if (app === 'waze') return `https://waze.com/ul?ll=${point}&navigate=yes`;
  if (app === 'apple') return `https://maps.apple.com/?daddr=${point}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(point)}&travelmode=driving`;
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
 * Turn-by-turn navigation. iOS probes the scheme (declared in LSApplicationQueriesSchemes);
 * Android opens the intent directly because package visibility makes canOpenURL unreliable.
 * Falls back to the web map when the app is not installed.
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

export function buildCallUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/** Address-only navigation for jobs that have no stored coordinates yet. */
export async function openAddressInMaps(address: string, app: MapApp = 'google'): Promise<boolean> {
  if (!MAP_NAVIGATION_ENABLED) return false;
  const query = encodeURIComponent(address);
  if (Platform.OS === 'ios' && app === 'apple') return tryOpen(`http://maps.apple.com/?daddr=${query}`);
  if (app === 'waze') return tryOpen(`https://waze.com/ul?q=${query}&navigate=yes`);
  return tryOpen(`https://www.google.com/maps/dir/?api=1&destination=${query}&travelmode=driving`);
}

export function buildWhatsAppUrl(phone: string, message?: string): string {
  const normalized = phone.replace(/[^\d]/g, '');
  const suffix = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${suffix}`;
}
