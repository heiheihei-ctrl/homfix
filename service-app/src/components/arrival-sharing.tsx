import { isAxiosError } from 'axios';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api/client';
import { isMoving, STATIONARY_UPLOAD_INTERVAL_MS } from '@/lib/device/arrival-cadence';
import {
  ARRIVAL_UPDATE_INTERVAL_MS,
  watchArrivalLocation,
  type ArrivalFix,
} from '@/lib/device/arrival-location';

const MAX_FIX_AGE_MS = 15_000;

export function useArrivalSharing(taskId: string | null) {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const sharingOrderId = focused ? taskId : null;
  const [foreground, setForeground] = useState(
    () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  const previousUpload = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!sharingOrderId) return;
    const endpoint = '/worker/tasks/' + sharingOrderId + '/arrival';
    return () => {
      previousUpload.current = previousUpload.current
        .then(() => api.post(endpoint, { sharing: false }))
        .catch(() => undefined);
    };
  }, [sharingOrderId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!sharingOrderId || !foreground) return;

    const endpoint = '/worker/tasks/' + sharingOrderId + '/arrival';
    let active = true;
    let uploading = false;
    let lastAttempt = 0;
    let lastAcceptedFix: ArrivalFix | undefined;
    let lastAcceptedAt = 0;
    const stopWatch = watchArrivalLocation(
      ({ coords, timestamp }) => {
        const now = Date.now();
        if (uploading || now - timestamp > MAX_FIX_AGE_MS) return;
        if (now - lastAttempt < ARRIVAL_UPDATE_INTERVAL_MS) return;
        if (
          !isMoving(coords, lastAcceptedFix) &&
          now - lastAcceptedAt < STATIONARY_UPLOAD_INTERVAL_MS
        )
          return;
        uploading = true;
        lastAttempt = now;
        previousUpload.current = previousUpload.current
          .then(async () => {
            if (!active) return;
            const fixAgeMs = Math.max(0, Date.now() - timestamp);
            if (fixAgeMs > MAX_FIX_AGE_MS) return;
            const { data } = await api.post<{ sharing: boolean; accepted?: boolean }>(endpoint, {
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
              fixAgeMs,
            });
            if (!active) return;
            if (data?.accepted === false || data?.sharing !== true) return;
            lastAcceptedFix = coords;
            lastAcceptedAt = Date.now();
          })
          .catch((error: unknown) => {
            if (active && isAxiosError(error) && error.response?.status === 404) stopWatch();
          })
          .finally(() => {
            uploading = false;
          });
      },
      () => undefined,
    );

    return () => {
      active = false;
      stopWatch();
    };
  }, [foreground, sharingOrderId]);
}
