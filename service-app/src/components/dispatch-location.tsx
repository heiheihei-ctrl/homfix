import { useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { api } from '@/lib/api/client';
import { watchArrivalLocation, type ArrivalFix } from '@/lib/device/arrival-location';
import i18n from '@/lib/i18n';

const LOCATION_PATH = '/worker/dispatch-location';
const REPORT_INTERVAL_MS = 45_000;
const MAX_FIX_AGE_MS = 45_000;
let latest: { coords: ArrivalFix; timestamp: number } | undefined;

function report(coords: ArrivalFix) {
  const { latitude, longitude } = coords;
  return api.post(LOCATION_PATH, { latitude, longitude }, { timeout: 5_000 });
}

function locationRequired() {
  return new Error(i18n.t('dispatch.locationRequired'));
}

export async function reportLocationBeforeAccept() {
  if (Platform.OS !== 'web') {
    const [permission, enabled] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.hasServicesEnabledAsync(),
    ]);
    if (!permission.granted || !enabled) throw locationRequired();
  } else if (navigator.permissions) {
    const permission = await navigator.permissions.query({ name: 'geolocation' }).catch(() => null);
    if (permission?.state === 'denied') throw locationRequired();
  }
  const fix = latest;
  if (!fix || Date.now() - fix.timestamp > MAX_FIX_AGE_MS) throw locationRequired();
  await report(fix.coords);
}

export function DispatchLocation({ accountId }: { accountId: string }) {
  const queryClient = useQueryClient();
  const [foreground, setForeground] = useState(() =>
    AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!foreground) return;
    let pending = false;
    let lastReport = 0;
    const stop = watchArrivalLocation(
      (fix) => {
        latest = fix;
        if (pending || Date.now() - lastReport < REPORT_INTERVAL_MS) return;
        pending = true;
        void report(fix.coords)
          .then(() => {
            const firstReport = lastReport === 0;
            lastReport = Date.now();
            if (firstReport) {
              void queryClient.invalidateQueries({ queryKey: ['workboard'] });
              void queryClient.invalidateQueries({ queryKey: ['grab'] });
            }
          })
          .catch(() => undefined)
          .finally(() => { pending = false; });
      },
      () => { latest = undefined; },
    );
    return () => {
      latest = undefined;
      stop();
    };
  }, [accountId, foreground, queryClient]);

  return null;
}
