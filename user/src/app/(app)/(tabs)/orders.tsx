import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OrderCard } from '@/components/order-card';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useOrders } from '@/hooks/queries/orders';
import { ORDER_FILTERS } from '@/lib/orders';
import { routes } from '@/lib/routes';
import type { OrderFilter } from '@/types';

export default function OrdersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ filter?: string }>();
  const initial = (params.filter as OrderFilter | undefined) ?? 'all';
  const [filter, setFilter] = useState<OrderFilter>(initial);

  const ordersQuery = useOrders(filter);
  const orders = ordersQuery.data?.items ?? [];

  return (
    <View className="flex-1 bg-sand-100" style={{ paddingTop: insets.top }}>
      <View className="px-4 pb-3 pt-2">
        <AppText variant="title">{t('orders.title')}</AppText>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}
        >
          {ORDER_FILTERS.map((item) => {
            const active = item.key === filter;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                className={`rounded-full border px-4 py-2 ${
                  active ? 'border-ink-900 bg-ink-900' : 'border-ink-100 bg-white'
                }`}
              >
                <AppText
                  className={`text-[12px] font-semibold ${active ? 'text-white' : 'text-ink-700'}`}
                >
                  {t(item.labelKey)}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={ordersQuery.isRefetching}
            onRefresh={() => void ordersQuery.refetch()}
            tintColor={colors.brand}
          />
        }
      >
        {ordersQuery.isLoading ? (
          <View className="gap-3">
            {[0, 1, 2].map((key) => (
              <LoadingBlock key={key} height={112} />
            ))}
          </View>
        ) : ordersQuery.isError ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void ordersQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : orders.length === 0 ? (
          <EmptyState
            icon="clipboard-text-outline"
            title={t('orders.empty')}
            description={t('orders.emptyHint')}
            actionLabel={t('service.bookNow')}
            onAction={() => router.push(routes.category())}
          />
        ) : (
          <View className="gap-3">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                onPress={() => router.push(routes.order(order.id))}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
