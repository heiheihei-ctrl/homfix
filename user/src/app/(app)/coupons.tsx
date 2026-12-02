import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { CouponCard } from '@/components/coupon-card';
import { AppBar } from '@/components/ui/app-bar';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useCoupons } from '@/hooks/queries/user';
import { routes } from '@/lib/routes';
import type { Coupon } from '@/types';

const TABS: { key: Coupon['status']; labelKey: string }[] = [
  { key: 'unused', labelKey: 'coupons.unused' },
  { key: 'used', labelKey: 'coupons.used' },
  { key: 'expired', labelKey: 'coupons.expired' },
];

export default function CouponsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [status, setStatus] = useState<Coupon['status']>('unused');
  const couponsQuery = useCoupons(status);
  const coupons = couponsQuery.data?.items ?? [];

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('coupons.title')} />

      <View className="flex-row gap-2 px-4 pb-3 pt-2">
        {TABS.map((tab) => {
          const active = tab.key === status;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setStatus(tab.key)}
              className={`flex-1 items-center rounded-full py-2 ${
                active ? 'bg-ink-900' : 'border border-ink-100 bg-white'
              }`}
            >
              <AppText
                className={`text-[12px] font-semibold ${active ? 'text-white' : 'text-ink-700'}`}
              >
                {t(tab.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={couponsQuery.isRefetching}
            onRefresh={() => void couponsQuery.refetch()}
            tintColor={colors.brand}
          />
        }
      >
        {couponsQuery.isLoading ? (
          <LoadingBlock height={96} />
        ) : coupons.length === 0 ? (
          <EmptyState
            icon="ticket-percent-outline"
            title={t('coupons.empty')}
            actionLabel={t('service.bookNow')}
            onAction={() => router.push(routes.category())}
          />
        ) : (
          coupons.map((coupon) => (
            <View key={coupon.id} className="gap-2">
              <CouponCard coupon={coupon} />
              {coupon.status === 'unused' ? (
                <View className="items-end">
                  <Pressable
                    onPress={() => router.push(routes.category())}
                    accessibilityRole="button"
                    accessibilityLabel={t('coupons.use')}
                    className="rounded-full bg-brand-500 px-5 py-2"
                  >
                    <AppText className="text-[13px] font-bold text-white">
                      {t('coupons.use')}
                    </AppText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
