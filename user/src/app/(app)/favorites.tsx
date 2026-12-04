import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { ServiceCard } from '@/components/service-card';
import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useFavorites, useToggleFavorite } from '@/hooks/queries/catalog';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

export default function FavoritesScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const favoritesQuery = useFavorites();
  const toggle = useToggleFavorite();
  const items = favoritesQuery.data?.items ?? [];

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('favorites.title')} subtitle={`${items.length}`} />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {favoritesQuery.isLoading ? (
          <View className="gap-2">
            <LoadingBlock height={72} />
            <LoadingBlock height={72} />
            <LoadingBlock height={72} />
          </View>
        ) : items.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title={t('favorites.empty')}
            description={t('favorites.emptyHint')}
            actionLabel={t('service.detailTitle')}
            onAction={() => router.push(routes.category())}
          />
        ) : (
          <View className="gap-2.5">
            {items.map((service) => (
              <View key={service.id} className="flex-row items-center gap-2">
                <View className="flex-1">
                  <ServiceCard
                    service={service}
                    variant="row"
                    onPress={() => router.push(routes.service(service.id))}
                  />
                </View>
                <Pressable
                  onPress={() =>
                    toggle.mutate(service.id, {
                      onSuccess: () => toast(t('favorites.removed')),
                    })
                  }
                  className="h-10 w-10 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.destructiveSurface }}
                  accessibilityLabel={`${service.id} ${tl(service.name)}`}
                  hitSlop={6}
                >
                  <AppIcon name="heart" size={18} color={colors.destructiveText} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
