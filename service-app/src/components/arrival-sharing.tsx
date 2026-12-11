import { isAxiosError } from 'axios';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, Platform, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { api } from '@/lib/api/client';
import { isMoving, STATIONARY_UPLOAD_INTERVAL_MS } from '@/lib/device/arrival-cadence';
import {
  ARRIVAL_UPDATE_INTERVAL_MS,
  watchArrivalLocation,
  type ArrivalFix,
} from '@/lib/device/arrival-location';

const MAX_FIX_AGE_MS = 15_000;
const UPLOAD_EXPIRY_MS = 35_000;
type SharingFailure =
  | 'insecure' | 'denied' | 'deniedSettings' | 'approximate' | 'servicesOff' | 'noFix'
  | 'uploadFailed' | 'endpointUnavailable';

function uploadFailure(error: unknown): SharingFailure {
  return isAxiosError(error) && error.response?.status === 404
    ? 'endpointUnavailable'
    : 'uploadFailed';
}

export function useArrivalSharing(taskId: string | null) {
  const [sharingOrderId, setSharingOrderId] = useState<string | null>(null);
  const requested = taskId !== null && taskId === sharingOrderId;
  const [status, setStatus] = useState<
    'idle' | 'locating' | 'sharing' | 'reconnecting' | SharingFailure
  >('idle');
  const [background, setBackground] = useState(AppState.currentState === 'background');
  const previousUpload = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!taskId || !requested) return;
    const endpoint = '/worker/tasks/' + taskId + '/arrival';
    return () => {
      previousUpload.current = previousUpload.current
        .then(() => api.post(endpoint, { sharing: false }))
        .catch(() => undefined);
    };
  }, [requested, taskId]);

  useFocusEffect(
    useCallback(
      () => () => {
        setSharingOrderId(null);
        setStatus('idle');
      },
      [],
    ),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        setStatus((current) => (current === 'sharing' ? 'reconnecting' : current));
      }
      setBackground(state === 'background');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!taskId || !requested || background) return;

    const endpoint = '/worker/tasks/' + taskId + '/arrival';
    let active = true;
    let uploading = false;
    let lastAttempt = 0;
    let lastAcceptedFix: ArrivalFix | undefined;
    let lastAcceptedAt = 0;
    let expiry: ReturnType<typeof setTimeout>;

    const stopWithError = (reason: SharingFailure) => {
      if (!active) return;
      setStatus(reason);
      setSharingOrderId(null);
    };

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
            if (data?.accepted === false) {
              if (!data.sharing) setStatus('reconnecting');
              return;
            }
            if (data?.sharing !== true) return stopWithError('endpointUnavailable');
            lastAcceptedFix = coords;
            lastAcceptedAt = Date.now();
            setStatus('sharing');
            clearTimeout(expiry);
            expiry = setTimeout(() => setStatus('reconnecting'), UPLOAD_EXPIRY_MS);
          })
          .catch((error: unknown) => {
            if (!active) return;
            const reason = uploadFailure(error);
            if (reason === 'endpointUnavailable') stopWithError(reason);
            else setStatus('reconnecting');
          })
          .finally(() => {
            uploading = false;
          });
      },
      (reason) => {
        if (reason === 'noFix') setStatus('noFix');
        else stopWithError(reason);
      },
    );

    return () => {
      active = false;
      clearTimeout(expiry);
      stopWatch();
    };
  }, [background, requested, taskId]);
  return {
    requested,
    status: background && requested ? 'reconnecting' : status,
    toggle: () => {
      setStatus(requested ? 'idle' : 'locating');
      setSharingOrderId(requested ? null : taskId);
    },
  };
}

export function ArrivalSharing({
  status,
  requested,
  toggle,
}: ReturnType<typeof useArrivalSharing>) {
  const { t } = useTranslation();
  const showSettings = Platform.OS !== 'web' &&
    ['deniedSettings', 'approximate', 'servicesOff'].includes(status);

  return (
    <View className="gap-2 rounded-2xl bg-white p-4">
      <AppText weight="bold">{t('arrival.title')}</AppText>
      <AppText variant="caption" tone="muted">
        {t('arrival.' + status)}
      </AppText>
      <AppButton
        label={t(requested ? 'arrival.stop' : 'arrival.start')}
        variant="outline"
        onPress={toggle}
      />
      {showSettings ? (
        <AppButton label={t('arrival.openSettings')} variant="ghost" onPress={() => {
          const open = status === 'servicesOff' && Platform.OS === 'android'
            ? Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')
            : Linking.openSettings();
          void open.catch(() => undefined);
        }} />
      ) : null}
    </View>
  );
}
