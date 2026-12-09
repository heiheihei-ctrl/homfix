import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { CouponCard } from '@/components/coupon-card';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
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
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<Coupon['status']>('unused');
  const couponsQuery = useCoupons(status);
  const coupons = couponsQuery.data?.items ?? [];

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('coupons.title')} />

      <View className="flex-row flex-wrap gap-2 p-4">
        {TABS.map((tab) => {
          const active = tab.key === status;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setStatus(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className="items-center rounded-full px-3 py-2"
              style={{ backgroundColor: active ? authColors.teal : authColors.tint }}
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
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 24,
          gap: 12,
        }}
        refreshControl={
          <RefreshControl
            refreshing={couponsQuery.isRefetching}
            onRefresh={() => void couponsQuery.refetch()}
            tintColor={authColors.teal}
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
            <CouponCard
              key={coupon.id}
              coupon={coupon}
              onPress={() => router.push(routes.category())}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}
