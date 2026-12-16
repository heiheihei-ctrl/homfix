import { requireOptionalNativeModule } from 'expo';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

export const ARRIVAL_UPDATE_INTERVAL_MS = 5_000;
const FIRST_FIX_TIMEOUT_MS = 20_000;
const WATCH_STALE_MS = 35_000;
const MAX_FIX_AGE_MS = 15_000;
const MAX_ACCURACY_METERS = 120;

export type ArrivalFix = Pick<
  Location.LocationObjectCoords,
  'latitude' | 'longitude' | 'accuracy' | 'speed'
>;
type Position = { coords: ArrivalFix; timestamp: number };
type LocationIssue = 'insecure' | 'denied' | 'deniedSettings' | 'approximate' | 'servicesOff' | 'noFix';

export function watchArrivalLocation(
  onPosition: (position: Position) => void,
  onIssue: (issue: LocationIssue) => void,
) {
  let active = true;
  let generation = 0;
  let removeWatch: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout>;
  let preferAndroidProvider = false;

  function restart(delay: number, reportStale = false) {
    clearTimeout(retry);
    retry = setTimeout(() => {
      if (!active) return;
      if (reportStale) onIssue('noFix');
      void start();
    }, delay);
  }

  async function start() {
    const attempt = ++generation;
    removeWatch?.();
    removeWatch = undefined;

    const accept = (position: Position) => {
      if (!active || attempt !== generation) return;
      if (!Number.isFinite(position.timestamp) || Date.now() - position.timestamp > MAX_FIX_AGE_MS ||
          (position.coords.accuracy != null && position.coords.accuracy > MAX_ACCURACY_METERS)) return;
      onPosition(position);
      restart(WATCH_STALE_MS, true);
    };
    const unavailable = () => {
      if (!active || attempt !== generation) return;
      onIssue('noFix');
      restart(ARRIVAL_UPDATE_INTERVAL_MS);
    };

    try {
      if (Platform.OS === 'web') {
        if (!window.isSecureContext) return onIssue('insecure');
        if (!navigator.geolocation) return onIssue('noFix');

        navigator.geolocation.getCurrentPosition(
          (position) => {
            accept(position);
            if (active && attempt === generation) restart(ARRIVAL_UPDATE_INTERVAL_MS);
          },
          (error) => {
            if (!active || attempt !== generation) return;
            if (error.code === error.PERMISSION_DENIED) onIssue('denied');
            else unavailable();
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: FIRST_FIX_TIMEOUT_MS },
        );
        return;
      }

      const current = await Location.getForegroundPermissionsAsync();
      if (!active || attempt !== generation) return;
      const permission = current.granted || !current.canAskAgain
        ? current : await Location.requestForegroundPermissionsAsync();
      if (!active || attempt !== generation) return;
      if (!permission.granted) return onIssue(permission.canAskAgain ? 'denied' : 'deniedSettings');
      if (permission.android?.accuracy === 'coarse' || permission.ios?.accuracy === 'reduced') {
        return onIssue('approximate');
      }
      const enabled = await Location.hasServicesEnabledAsync();
      if (!active || attempt !== generation) return;
      if (!enabled) return onIssue('servicesOff');

      if (Platform.OS === 'android' && requireOptionalNativeModule('LocationModuleNext')) {
        const next = await import('expo-location/next').catch(() => null);
        if (!active || attempt !== generation) return;
        if (next) {
          const { Location: positions, LocationProfile, LocationProvider } = next;
          const useSystemProvider = preferAndroidProvider;
          preferAndroidProvider = true;
          try {
            positions.setLocationProvider(useSystemProvider
              ? LocationProvider.Android()
              : LocationProvider.Fallback([LocationProvider.Gms(), LocationProvider.Android()]));
            if (useSystemProvider) {
              retry = setTimeout(() => onIssue('noFix'), FIRST_FIX_TIMEOUT_MS);
            } else {
              restart(FIRST_FIX_TIMEOUT_MS);
            }
            const watch = positions.watchPosition({
              profile: LocationProfile.AUTOMOTIVE_NAVIGATION,
              onPosition: ({ coordinates, horizontalAccuracy, speed, timestamp }) => {
                accept({ coords: { ...coordinates, accuracy: horizontalAccuracy, speed }, timestamp });
              },
              onError: unavailable,
            });
            removeWatch = () => watch.dispose();
            return;
          } catch {
            clearTimeout(retry);
            if (!useSystemProvider) return unavailable();
          }
        }
      }

      restart(WATCH_STALE_MS, true);
      const watch = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          mayShowUserSettingsDialog: false,
          timeInterval: ARRIVAL_UPDATE_INTERVAL_MS,
          distanceInterval: 0,
        },
        accept,
        unavailable,
      );
      if (active && attempt === generation) removeWatch = () => watch.remove();
      else watch.remove();
    } catch {
      unavailable();
    }
  }

  void start();
  return () => {
    active = false;
    clearTimeout(retry);
    removeWatch?.();
  };
}

/** Require a fresh, precise fix for each check-in, including warranty visits. */
export function checkinLocation() {
  return new Promise<{ latitude: number; longitude: number; accuracy: number } | null>((resolve) => {
    let stop: (() => void) | undefined;
    const finish = (location: { latitude: number; longitude: number; accuracy: number } | null) => {
      clearTimeout(timeout);
      stop?.();
      resolve(location);
    };
    const timeout = setTimeout(() => finish(null), FIRST_FIX_TIMEOUT_MS);
    stop = watchArrivalLocation(({ coords }) => {
      const { latitude, longitude, accuracy } = coords;
      if (accuracy != null && accuracy > 0 && accuracy <= 100 &&
          Number.isFinite(latitude) && Number.isFinite(longitude)) {
        finish({ latitude, longitude, accuracy });
      }
    }, () => finish(null));
  });
}
