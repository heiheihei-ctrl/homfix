import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPill } from '@/components/account-cards';
import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { FormDialog } from '@/components/ui/form-dialog';
import { shadow } from '@/constants/theme';
import { useDeleteHouse, useHouses, useSetDefaultHouse } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { MAP_NAVIGATION_ENABLED, openInMaps } from '@/lib/navigation/maps';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';
import type { House } from '@/types';

export default function HousesScreen() {
  const { t } = useTranslation();
  const { add } = useLocalSearchParams<{ add?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const housesQuery = useHouses();
  const deleteHouse = useDeleteHouse();
  const setDefault = useSetDefaultHouse();

  const [houseToDelete, setHouseToDelete] = useState<House | null>(null);
  const houses = housesQuery.data?.items ?? [];

  const confirmDelete = (house: House) => {
    setHouseToDelete(null);
    deleteHouse.mutate(house.id, { onSuccess: () => toast(t('houses.deleted')) });
  };

  const remove = (house: House) => {
    if (Platform.OS === 'web') return confirmDelete(house);
    setHouseToDelete(house);
  };

  if (add === '1') return <Redirect href={routes.addHouse()} />;

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('houses.title')} />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 12 }}
      >
        <View className="self-start">
          <AuthPrimaryButton
            label={t('houses.add')}
            onPress={() => router.push(routes.addHouse())}
          />
        </View>
        {housesQuery.isLoading ? (
          <>
            <LoadingBlock height={110} />
            <LoadingBlock height={110} />
          </>
        ) : housesQuery.isError && !housesQuery.data ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void housesQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : houses.length === 0 ? (
          <EmptyState
            icon="home-plus-outline"
            title={t('houses.empty')}
            description={t('houses.emptyHint')}
          />
        ) : (
          houses.map((house) => (
            <View key={house.id} className="gap-3 rounded-3xl bg-white p-4" style={shadow.card}>
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-1 flex-row flex-wrap items-center gap-2">
                  <AppIcon name="home-outline" size={19} color={authColors.teal} />
                  <AppText variant="label" style={{ color: authColors.ink }}>
                    {house.label}
                  </AppText>
                  {house.isDefault ? (
                    <AccountPill label={t('houses.default')} tone="success" />
                  ) : null}
                </View>
                <View className="shrink-0 flex-row items-center gap-3">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('houses.edit')}
                    onPress={() => router.push(routes.editHouse(house.id))}
                    className="min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-1"
                  >
                    <AppIcon name="pencil-outline" size={17} color={authColors.teal} />
                    <AppText variant="caption" weight="bold" style={{ color: authColors.teal }}>
                      {t('common.edit')}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: deleteHouse.isPending }}
                    disabled={deleteHouse.isPending}
                    onPress={() => remove(house)}
                    className="min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-1"
                  >
                    <AppIcon name="trash-can-outline" size={17} color={authColors.error} />
                    <AppText variant="caption" weight="bold" style={{ color: authColors.error }}>
                      {t('common.delete')}
                    </AppText>
                  </Pressable>
                </View>
              </View>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {[house.contactName, house.phone].filter(Boolean).join(' · ')}
              </AppText>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {[
                  house.addressLine,
                  house.countryCode !== 'SG' && house.city,
                  house.state !== house.city && house.state,
                  house.postcode,
                  house.countryCode && t(`houses.countryNames.${house.countryCode}`),
                ]
                  .filter(Boolean)
                  .join(', ')}
              </AppText>
              <View
                className="flex-row flex-wrap items-center gap-2"
                style={house.isDefault &&
                  !(MAP_NAVIGATION_ENABLED && house.latitude != null && house.longitude != null)
                  ? { display: 'none' }
                  : undefined}
              >
                {!house.isDefault ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={setDefault.isPending}
                    onPress={() =>
                      setDefault.mutate(house.id, {
                        onSuccess: () => toast(t('houses.defaultSet')),
                        onError: (error) => toast(getApiErrorMessage(error)),
                      })
                    }
                    className="min-h-[44px] justify-center px-3"
                  >
                    <AppText variant="caption" weight="bold" style={{ color: authColors.teal }}>
                      {t('houses.setDefault')}
                    </AppText>
                  </Pressable>
                ) : null}
                {MAP_NAVIGATION_ENABLED && house.latitude != null && house.longitude != null ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void openInMaps({
                        latitude: house.latitude as number,
                        longitude: house.longitude as number,
                        label: house.label,
                      })
                    }
                    className="min-h-[44px] justify-center rounded-full border px-5"
                    style={{ borderColor: authColors.line }}
                  >
                    <AppText variant="caption" weight="bold" style={{ color: authColors.teal }}>
                      {t('houses.navigate')}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {houseToDelete ? (
        <FormDialog
          visible
          title={t('houses.deleteConfirm')}
          onDismiss={() => setHouseToDelete(null)}
          footer={
            <View className="flex-row justify-end gap-2">
              <AppButton
                label={t('common.cancel')}
                variant="ghost"
                compact
                fullWidth={false}
                onPress={() => setHouseToDelete(null)}
              />
              <AppButton
                label={t('common.delete')}
                variant="danger"
                compact
                fullWidth={false}
                onPress={() => confirmDelete(houseToDelete)}
              />
            </View>
          }
        >
          <AppText>{houseToDelete.addressLine}</AppText>
        </FormDialog>
      ) : null}
    </View>
  );
}
