import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ArrivalMap } from '@/components/order/arrival-map';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api/client';
import { distanceInKm, type Coordinates } from '@/lib/device/location';
import { formatTime } from '@/lib/format';

interface Arrival {
  active: boolean;
  position: Coordinates | null;
  destination: Coordinates | null;
  updatedAt?: string;
  remainingMs?: number;
}

const LIVE_REFRESH_MS = 5_000;
const WAITING_REFRESH_MS = 10_000;
const LOCATION_LIFETIME_MS = 45_000;

function useFixExpiry(data: Arrival | undefined, receivedAt: number) {
  const [expiredSample, setExpiredSample] = useState<string>();
  const updatedAt = data?.updatedAt;
  const remainingMs = data?.remainingMs;
  const sample = updatedAt ? updatedAt + ':' + receivedAt : undefined;
  useEffect(() => {
    if (!sample || !updatedAt) return;
    const expiresAt =
      remainingMs === undefined
        ? new Date(updatedAt).getTime() + LOCATION_LIFETIME_MS
        : receivedAt + remainingMs;
    const timeout = setTimeout(() => setExpiredSample(sample), Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timeout);
  }, [remainingMs, receivedAt, sample, updatedAt]);
  return Boolean(sample && expiredSample === sample);
}

function canShowPreviousLocation(error: unknown) {
  if (!isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || status >= 500 || status === 429;
}

export function ArrivalCard({ orderId }: { orderId: string }) {
  const { t } = useTranslation();
  const focused = useIsFocused();
  const query = useQuery({
    queryKey: ['order-arrival', orderId],
    queryFn: async ({ signal }) => {
      const { data } = await api.get<Arrival>('/orders/' + orderId + '/arrival', { signal });
      return data;
    },
    enabled: focused,
    refetchInterval: ({ state }) => {
      if (!focused || state.data?.active === false) return false;
      return state.data?.position && !state.error ? LIVE_REFRESH_MS : WAITING_REFRESH_MS;
    },
    gcTime: 0,
    retry: false,
  });

  const expired = useFixExpiry(query.data, query.dataUpdatedAt);
  if (!focused || query.data?.active === false) return null;
  const updatedAt = query.data?.updatedAt;
  const reconnecting = query.isError || query.fetchStatus === 'paused';
  const showLocation = !expired && (!query.isError || canShowPreviousLocation(query.error));
  const position = showLocation ? query.data?.position : null;
  const destination = query.data?.destination;
  const meters =
    position && destination ? Math.round(distanceInKm(position, destination) * 1000) : null;

  return (
    <Card className="gap-3">
      <AppText weight="bold">{t('arrival.title')}</AppText>
      {position && updatedAt ? (
        <View className="gap-2">
          <AppText weight="bold" tone="brand">
            {meters === null ? t('arrival.noDistance') : t('arrival.distance', { meters })}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t('arrival.updated', {
              time: formatTime(updatedAt),
            })}
          </AppText>
          {reconnecting ? (
            <AppText variant="caption" tone="muted">
              {t('arrival.lastKnown')}
            </AppText>
          ) : null}
          <ArrivalMap position={position} label={t('arrival.marker')} destination={destination} />
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {t(query.isError ? 'arrival.unavailable' : 'arrival.waiting')}
        </AppText>
      )}
    </Card>
  );
}
