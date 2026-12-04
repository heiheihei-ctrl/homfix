import * as Location from 'expo-location';
import { Platform } from 'react-native';

export const ARRIVAL_UPDATE_INTERVAL_MS = 5_000;
const WATCH_RESTART_MS = 20_000;

export type ArrivalFix = Pick<
  Location.LocationObjectCoords,
  'latitude' | 'longitude' | 'accuracy' | 'speed'
>;
type Position = { coords: ArrivalFix; timestamp: number };
type LocationIssue = 'insecure' | 'denied' | 'noFix';

export function watchArrivalLocation(
  onPosition: (position: Position) => void,
  onIssue: (issue: LocationIssue) => void,
) {
  let active = true;
  let generation = 0;
  let removeWatch: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout>;

  function restart(delay: number) {
    clearTimeout(retry);
    retry = setTimeout(() => {
      if (active) void start();
    }, delay);
  }

  async function start() {
    const attempt = ++generation;
    removeWatch?.();
    removeWatch = undefined;

    const accept = (position: Position) => {
      if (!active || attempt !== generation) return;
      onPosition(position);
      restart(WATCH_RESTART_MS);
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
          { enableHighAccuracy: false, maximumAge: 0, timeout: WATCH_RESTART_MS },
        );
        return;
      }

      const permission = await Location.requestForegroundPermissionsAsync();
      if (!active || attempt !== generation) return;
      if (!permission.granted) return onIssue('denied');

      restart(WATCH_RESTART_MS);
      const watch = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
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
