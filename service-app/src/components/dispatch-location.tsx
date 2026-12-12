import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api/client';
import { watchArrivalLocation, type ArrivalFix } from '@/lib/device/arrival-location';

const LOCATION_PATH = '/worker/dispatch-location';
const REPORT_INTERVAL_MS = 45_000;

function report(coords: ArrivalFix) {
  const { latitude, longitude } = coords;
  return api.post(LOCATION_PATH, { latitude, longitude }, { timeout: 5_000 });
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
      () => undefined,
    );
    return stop;
  }, [accountId, foreground, queryClient]);

  return null;
}
