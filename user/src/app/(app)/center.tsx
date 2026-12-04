import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View, Linking } from 'react-native';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card, PressableCard } from '@/components/ui/card';
import { LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useCenters } from '@/hooks/queries/catalog';
import {
  distanceInKm,
  findNearestCenter,
  getCurrentCoordinates,
  LOCATION_ENABLED,
  requestForegroundPermission,
  type Coordinates,
} from '@/lib/device/location';
import { useLocalized } from '@/lib/i18n/use-localized';
import { buildCallUrl, MAP_NAVIGATION_ENABLED, openInMaps } from '@/lib/navigation/maps';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function CenterScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const centersQuery = useCenters();
  const setLocationEnabled = usePreferencesStore((state) => state.setLocationEnabled);
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);

  const centers = centersQuery.data ?? [];
  const locatedCenters = centers.filter(
    ({ latitude, longitude }) =>
      Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0),
  );
  const nearestId = origin ? findNearestCenter(origin, locatedCenters)?.center.id : undefined;

  const detect = async () => {
    setLocating(true);
    try {
      const permission = await requestForegroundPermission();
      if (!permission.granted) return toast(t('common.permissionDenied'));
      setLocationEnabled(true);
      const coords = await getCurrentCoordinates();
      if (!coords) return toast(t('center.locationUnavailable'));
      setOrigin(coords);
    } catch {
      toast(t('center.locationUnavailable'));
    } finally {
      setLocating(false);
    }
  };

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('center.title')} />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}>
        {LOCATION_ENABLED ? (
          <PressableCard
            className="flex-row items-center gap-3"
            onPress={() => void detect()}
            disabled={locating}
            accessibilityRole="button"
            accessibilityLabel={t('center.detect')}
          >
            <View className="h-10 w-10 items-center justify-center rounded-2xl bg-brand-50">
              <AppIcon name="crosshairs-gps" size={20} color={colors.brand} />
            </View>
            <View className="flex-1">
              <AppText variant="label">{t('center.detect')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('settings.locationHint')}
              </AppText>
            </View>
            {locating ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <AppIcon name="chevron-right" size={18} color={colors.inkMuted} />
            )}
          </PressableCard>
        ) : null}

        {centersQuery.isLoading ? <LoadingBlock height={120} /> : null}

        {centers.map((center) => {
          const isNearest = center.id === nearestId;
          const distance = origin && locatedCenters.includes(center)
            ? distanceInKm(origin, center)
            : null;
          return (
            <Card key={center.id} className={isNearest ? 'border-brand-300' : ''}>
              <View className="flex-row items-start gap-2">
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <AppText variant="subtitle" numberOfLines={1} className="flex-1">
                      {tl(center.name)}
                    </AppText>
                    {isNearest ? <Badge label={t('center.selected')} tone="brand" /> : null}
                  </View>
                  <AppText variant="caption" tone="muted" className="mt-1">
                    {tl(center.address)}
                  </AppText>
                  {distance !== null ? (
                    <AppText variant="caption" tone="muted">
                      {t('center.distance', { distance: Number(distance.toFixed(1)) })}
                    </AppText>
                  ) : null}
                </View>
              </View>

              <View className="mt-3 flex-row gap-2">
                <View className="flex-1">
                  <AppButton
                    label={t('center.call')}
                    variant="outline"
                    compact
                    onPress={() =>
                      void Linking.openURL(buildCallUrl(center.phone)).catch(() =>
                        toast(t('support.unavailable')),
                      )
                    }
                  />
                </View>
                {MAP_NAVIGATION_ENABLED ? (
                  <View className="flex-1">
                    <AppButton
                      label={t('center.navigate')}
                      variant="secondary"
                      compact
                      onPress={() =>
                        void openInMaps({
                          latitude: center.latitude,
                          longitude: center.longitude,
                          label: tl(center.name),
                        })
                      }
                    />
                  </View>
                ) : null}
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}
