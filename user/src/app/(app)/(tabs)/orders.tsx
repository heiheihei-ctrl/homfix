import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { OrderCountBadge } from '@/components/order/order-count-badge';
import { OrderCard } from '@/components/order-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { useOrders } from '@/hooks/queries/orders';
import { useLocalized } from '@/lib/i18n/use-localized';
import { ORDER_FILTERS } from '@/lib/orders';
import { routes } from '@/lib/routes';
import type { OrderFilter } from '@/types';

export default function OrdersScreen() {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter = ORDER_FILTERS.find((item) => item.key === params.filter)?.key ?? 'all';
  const [search, setSearch] = useState('');
  const filterBar = useRef<ComponentRef<typeof ScrollView>>(null);
  const filterCenters = useRef<Partial<Record<OrderFilter, number>>>({});
  const [barWidth, setBarWidth] = useState(0);

  const revealFilter = useCallback((animated: boolean) => {
    const center = filterCenters.current[filter];
    if (center === undefined || !barWidth) return;
    filterBar.current?.scrollTo({ x: Math.max(0, center - barWidth / 2), animated });
  }, [barWidth, filter]);

  useEffect(() => revealFilter(true), [revealFilter]);

  const ordersQuery = useOrders(filter);
  const confirmations = useOrders('confirmation');
  const pendingCount = confirmations.data?.total ?? 0;
  const keyword = search.trim().toLowerCase();
  const orders = (ordersQuery.data?.items ?? []).filter((order) =>
    !keyword || order.id.toLowerCase().includes(keyword) || order.originalOrderId?.toLowerCase().includes(keyword) ||
    tl(order.serviceName).toLowerCase().includes(keyword));

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <View
        className="flex-row items-center justify-between border-b bg-white px-5 pb-3"
        style={{ paddingTop: insets.top + 14, borderColor: authColors.tint }}
      >
        <AppText variant="title" style={{ color: authColors.ink }}>
          {t('orders.title')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orders.contactSupport')}
          className="h-11 w-9 items-center justify-center"
          onPress={() => router.push(routes.support)}
        >
          <AppIcon name="headphones" size={20} color={authColors.teal} />
        </Pressable>
      </View>

      <View className="mx-5 mt-4 flex-row items-center gap-2 rounded-full border bg-white px-3"
        style={{ borderColor: authColors.tint }}>
        <AppIcon name="magnify" size={18} color={authColors.teal} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          accessibilityLabel={t('orders.searchPlaceholder')}
          placeholder={t('orders.searchPlaceholder')}
          placeholderTextColor={authColors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="min-h-[44px] flex-1 p-0 text-sm"
          style={{ color: authColors.ink }}
        />
        {search ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('search.clear')}
            onPress={() => setSearch('')} className="h-11 w-10 items-center justify-center">
            <AppIcon name="close-circle" size={18} color={authColors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View>
        <ScrollView
          ref={filterBar}
          horizontal
          onLayout={({ nativeEvent }) => setBarWidth(nativeEvent.layout.width)}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 6, paddingHorizontal: 20, paddingVertical: 18 }}
        >
          {ORDER_FILTERS.map((item) => {
            const active = item.key === filter;
            const badge = item.key === 'confirmation' ? pendingCount : 0;
            const label = t(item.labelKey);
            return (
              <Pressable
                key={item.key}
                onPress={() => router.setParams({ filter: item.key })}
                onLayout={({ nativeEvent: { layout } }) => {
                  filterCenters.current[item.key] = layout.x + layout.width / 2;
                  if (active) revealFilter(false);
                }}
                accessibilityRole="tab"
                accessibilityLabel={badge ? `${label}, ${badge}` : label}
                accessibilityState={{ selected: active }}
                className="rounded-xl px-2.5 py-2.5"
                style={{ backgroundColor: active ? authColors.teal : authColors.tint }}
              >
                <AppText
                  variant="label"
                  style={{ color: active ? authColors.white : authColors.ink }}
                >
                  {label}
                </AppText>
                <OrderCountBadge count={badge} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={ordersQuery.isRefetching}
            onRefresh={() => {
              void ordersQuery.refetch();
              if (filter !== 'confirmation') void confirmations.refetch();
            }}
            tintColor={authColors.teal}
          />
        }
      >
        {ordersQuery.isLoading ? (
          <View className="gap-5">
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
        ) : orders.length === 0 && keyword ? (
          <EmptyState icon="magnify" title={t('orders.searchEmpty')} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon="clipboard-text-outline"
            title={t('orders.empty')}
            description={t('orders.emptyHint')}
            actionLabel={t('service.bookNow')}
            onAction={() => router.push(routes.category())}
          />
        ) : (
          <View className="gap-5">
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
