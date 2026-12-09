import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPill } from '@/components/account-cards';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader, useCatalogPrice } from '@/components/catalog-ui';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { shadow } from '@/constants/theme';
import { useFavorites, useToggleFavorite } from '@/hooks/queries/catalog';
import { getApiErrorMessage } from '@/lib/api/client';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

export default function FavoritesScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const favoritesQuery = useFavorites();
  const toggle = useToggleFavorite();
  const priceLabel = useCatalogPrice();
  const items = favoritesQuery.data?.items ?? [];

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('favorites.title')} />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 12 }}
      >
        {favoritesQuery.isLoading ? (
          <>
            <LoadingBlock height={110} />
            <LoadingBlock height={110} />
            <LoadingBlock height={110} />
          </>
        ) : favoritesQuery.isError && !favoritesQuery.data ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void favoritesQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title={t('favorites.empty')}
            description={t('favorites.emptyHint')}
            actionLabel={t('service.detailTitle')}
            onAction={() => router.push(routes.category())}
          />
        ) : (
          items.map((service) => (
            <View key={service.id} className="rounded-3xl bg-white p-4" style={shadow.card}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(routes.service(service.id))}
                className="gap-3"
              >
                <View className="flex-row flex-wrap items-center gap-2">
                  <AppText variant="label" style={{ color: authColors.ink }}>
                    {tl(service.name)}
                  </AppText>
                  <AccountPill label={t('favorites.saved')} tone="teal" />
                </View>
                <AppText variant="caption" style={{ color: authColors.muted }} numberOfLines={2}>
                  {tl(service.summary)}
                </AppText>
              </Pressable>
              <View className="mt-2 flex-row items-center justify-between gap-2">
                <AppText variant="label" style={{ color: authColors.ink }}>
                  {priceLabel(service)}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('favorites.remove')} · ${tl(service.name)}`}
                  disabled={toggle.isPending}
                  onPress={() =>
                    toggle.mutate(service.id, {
                      onSuccess: () => toast(t('favorites.removed')),
                      onError: (error) => toast(getApiErrorMessage(error)),
                    })
                  }
                  className="min-h-[44px] shrink justify-center px-2"
                >
                  <AppText variant="caption" weight="bold" style={{ color: authColors.teal }}>
                    {t('favorites.remove')}
                  </AppText>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
