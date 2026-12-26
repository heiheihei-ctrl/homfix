import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { api } from '@/lib/api/client';
import { routes } from '@/lib/routes';

type OwnedCard = {
  id: string;
  name: string;
  totalUses: number;
  remainingUses: number;
  services: { serviceId: number; uses: number; name: string }[];
  status: string;
  expiresAt: string;
};
const prefix = 'membershipCards.';

export default function MyMembershipCardsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const query = useQuery({
    queryKey: ['membership-cards', 'mine', i18n.language],
    queryFn: async () => (await api.get<OwnedCard[]>('/membership-cards/mine')).data,
  });
  const reload = () => void query.refetch();

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t(prefix + 'myCards')} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: bottom + 16, gap: 14 }}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={reload} />}
      >
        {query.isPending ? <LoadingBlock /> : query.isError && !query.data ? (
          <ErrorState message={t(prefix + 'error')} retryLabel={t(prefix + 'retry')} onRetry={reload} />
        ) : !query.data?.length ? (
          <EmptyState title={t(prefix + 'noOwnedCards')} icon="cards-outline" />
        ) : query.data.map((card) => {
          const usable = card.status === 'ACTIVE' && Date.parse(card.expiresAt) > query.dataUpdatedAt;
          const active = usable && card.services.some((service) => service.uses <= card.remainingUses);
          return (
            <View key={card.id} className="gap-3 rounded-3xl p-5" style={{ backgroundColor: authColors.deep }}>
              <View className="flex-row justify-between gap-2">
                <AppText variant="subtitle" style={{ color: authColors.white }}>{card.name}</AppText>
                <AppText variant="caption" style={{ color: authColors.white }}>
                  {t(prefix + (active ? 'active' : 'inactive'))}
                </AppText>
              </View>
              <AppText variant="title" style={{ color: authColors.white }}>
                {card.remainingUses} / {card.totalUses}
              </AppText>
              <AppText variant="caption" style={{ color: authColors.white }}>
                {t(prefix + 'expiresOn', { date: card.expiresAt.slice(0, 10) })}
              </AppText>
              {card.services.map((service) => (
                <View key={service.serviceId} className="flex-row items-center gap-3">
                  <AppText className="flex-1" variant="caption" style={{ color: authColors.white }}>
                    {service.name} · {t(prefix + 'consumption', { count: service.uses })}
                  </AppText>
                  {usable && service.uses <= card.remainingUses && (
                    <AppButton
                      label={t(prefix + 'choose')}
                      compact
                      fullWidth={false}
                      onPress={() => router.push(routes.bookingWithCard(String(service.serviceId), card.id))}
                    />
                  )}
                </View>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
