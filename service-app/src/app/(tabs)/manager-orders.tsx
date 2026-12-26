import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ProHeader, ProState, proColors } from '@/components/ui/pro-surface';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';

export default function ManagerOrdersScreen() {
  const { t, locale } = useLocalized();
  const orders = useQuery({ queryKey: ['manager-orders'], queryFn: workerApi.managerOrders });
  const { refetch } = orders;
  useFocusEffect(useCallback(() => { void refetch(); }, [refetch]));

  return <View className="flex-1" style={{ backgroundColor: proColors.background }}>
    <ProHeader title={t('manager.orders')} />
    <ScrollView contentContainerClassName="gap-4 p-5"
      refreshControl={<RefreshControl refreshing={orders.isRefetching} onRefresh={() => void orders.refetch()} />}>
      {orders.isError ? <ProState title={getApiErrorMessage(orders.error)} /> : null}
      {!orders.isPending && !orders.isError && !orders.data?.length
        ? <ProState title={t('manager.empty')} centered /> : null}
      {(orders.data ?? []).map(item => <Pressable key={item.id}
        accessibilityRole="button" onPress={() => router.push(routes.managerOrder(item.id))}
        className="gap-3 rounded-[20px] bg-white p-4">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <AppText variant="caption" tone="muted">{item.orderNo}</AppText>
            <AppText variant="subtitle">{item.serviceName}</AppText>
          </View>
          <AppIcon name="chevron-right" size={21} color={proColors.brand} />
        </View>
        <AppText variant="caption" tone="muted">{item.customerName} · {item.city}</AppText>
        {item.scheduledAt ? <AppText variant="caption" tone="muted">
          {t('manager.appointment')}: {formatDateTime(item.scheduledAt, locale)}
        </AppText> : null}
        <AppText variant="label" style={{ color: proColors.brand }}>
          {t('manager.currentPhase')}: {t(item.phase === 'design' ? 'manager.design'
            : item.phase === 'construction' ? 'manager.construction' : 'manager.survey')}
        </AppText>
      </Pressable>)}
    </ScrollView>
  </View>;
}
