import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CouponStrip,
  HomeBanner,
  HomeSectionBlock,
  ProductGrid,
  ShortcutGrid,
} from '@/components/home/home-sections';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { BRAND_MARK, BRAND_WORDMARK } from '@/constants/brand';
import { colors, shadow } from '@/constants/theme';
import { useHome, useServices } from '@/hooks/queries/catalog';
import { useUnreadNotificationCount } from '@/hooks/queries/user';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { ORDER_STATE_TONE } from '@/lib/orders';
import { routes } from '@/lib/routes';
import type { Service } from '@/types';

const HEADER_GRADIENT = ['#4CAF50', '#2E7D32'] as const;

export default function HomeScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const homeQuery = useHome();
  const servicesQuery = useServices();
  const unreadQuery = useUnreadNotificationCount();

  const home = homeQuery.data;
  const services = servicesQuery.data?.items ?? [];

  const refetchAll = () => {
    void homeQuery.refetch();
    void servicesQuery.refetch();
  };

  const openBanner = () => {
    const target = services.find((service) => service.id === home?.hero.serviceId) ?? services[0];
    if (target) router.push(routes.booking(target.id));
    else router.push(routes.category());
  };

  const goCategory = () => router.push(routes.category());
  const goService = (service: Service) => router.push(routes.service(service.id));
  const goBooking = (serviceId: string) => router.push(routes.booking(serviceId));

  const categories = Array.isArray(home?.categories) ? home.categories : [];
  const coupons = Array.isArray(home?.coupons) ? home.coupons : [];
  const primaryCategories = home?.primaryCategories?.length
    ? home.primaryCategories
    : categories.slice(0, 5);
  const shortcuts = home?.shortcuts ?? [];
  const sections = home?.sections ?? [];
  const products = home?.products ?? [];

  return (
    <View className="flex-1 bg-white">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={homeQuery.isRefetching || servicesQuery.isRefetching}
            onRefresh={refetchAll}
            tintColor={colors.brand}
          />
        }
      >
        <LinearGradient
          colors={HEADER_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingTop: insets.top }}
        >
          <View className="flex-row items-center justify-between px-4 pb-2 pt-2">
            <View className="flex-row items-center gap-2 rounded-lg bg-white px-2.5 py-1.5">
              <ExpoImage
                source={BRAND_MARK}
                contentFit="contain"
                style={{ width: 26, height: 24 }}
              />
              <View>
                <ExpoImage
                  source={BRAND_WORDMARK}
                  contentFit="contain"
                  style={{ width: 82, height: 20 }}
                />
                <AppText className="text-[9px] font-semibold leading-[10px] text-ink-500">
                  {t('home.brandTagline')}
                </AppText>
              </View>
            </View>
            <Pressable
              onPress={() => router.push(routes.notifications)}
              accessibilityRole="button"
              accessibilityLabel={t('profile.notifications')}
              className="h-9 w-9 items-center justify-center rounded-full bg-white/15"
            >
              <AppIcon name="bell-outline" size={19} color={colors.white} />
              {unreadQuery.data ? (
                <View className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger-500" />
              ) : null}
            </Pressable>
          </View>

          <View className="flex-row items-center gap-2 px-4 pb-3">
            <Pressable
              onPress={() => router.push(routes.center)}
              className="flex-row items-center gap-1 rounded-full bg-white px-3 py-2"
            >
              <AppIcon name="map-marker-radius-outline" size={15} color={colors.brand} />
              <AppText className="text-[12px] font-semibold text-ink-900">
                {t('home.location')}
              </AppText>
              <AppIcon name="chevron-down" size={14} color={colors.inkMuted} />
            </Pressable>
            <Pressable
              onPress={() => router.push(routes.search)}
              className="flex-1 flex-row items-center gap-2 rounded-full bg-white px-3.5 py-2.5"
            >
              <AppIcon name="magnify" size={16} color={colors.inkMuted} />
              <AppText className="flex-1 text-[12px] text-ink-400" numberOfLines={1}>
                {t('home.searchPlaceholder')}
              </AppText>
            </Pressable>
          </View>

          <View className="px-3 pb-8">
            {homeQuery.isLoading ? (
              <LoadingBlock height={178} />
            ) : home?.hero ? (
              <HomeBanner hero={home.hero} onPress={openBanner} />
            ) : null}
          </View>
        </LinearGradient>

        {homeQuery.isError || (!homeQuery.isLoading && !home) ? (
          <View className="px-4 pt-10">
            <ErrorState
              message={t('errors.server')}
              onRetry={refetchAll}
              retryLabel={t('common.retry')}
            />
          </View>
        ) : (
          <>
            <View className="-mt-6 rounded-t-[28px] bg-white px-4 pb-2 pt-4">
              <ShortcutGrid
                primaryCategories={primaryCategories}
                shortcuts={shortcuts}
                categories={categories}
                onSelect={(service) => goService(service)}
                onSelectCategory={(category) => router.push(routes.categoryDetail(category.id))}
                onAll={goCategory}
              />

              <View className="mt-4 gap-3 rounded-3xl border border-brand-100 bg-brand-50 p-4">
                <View className="flex-row items-center gap-2">
                  <AppIcon name="creation" size={20} color={colors.brand} />
                  <AppText className="text-base font-bold text-ink-900">
                    {t('diagnosis.title')}
                  </AppText>
                </View>
                <View className="flex-row gap-2">
                  {(['photo', 'voice'] as const).map((mode) => (
                    <Pressable
                      key={mode}
                      accessibilityRole="button"
                      onPress={() => router.push(routes.diagnosis(mode))}
                      className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-white px-2 py-3"
                    >
                      <AppIcon
                        name={mode === 'photo' ? 'camera-outline' : 'microphone-outline'}
                        size={19}
                        color={colors.brand}
                      />
                      <AppText className="font-semibold text-ink-900">
                        {t(`diagnosis.${mode}`)}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              </View>

              {home?.activeOrder ? (
                <Pressable
                  onPress={() => router.push(routes.order(home.activeOrder!.id))}
                  className="mt-3 flex-row items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-3"
                >
                  <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white">
                    <AppIcon name={home.activeOrder.icon} size={20} color={colors.brandDark} />
                  </View>
                  <View className="flex-1">
                    <AppText variant="caption" tone="muted">
                      {t('home.activeOrder')}
                    </AppText>
                    <View className="mt-0.5 flex-row items-center gap-2">
                      <AppText variant="label" numberOfLines={1}>
                        {tl(home.activeOrder.serviceName)}
                      </AppText>
                      <Badge
                        label={t(`orders.state.${home.activeOrder.state}`)}
                        tone={ORDER_STATE_TONE[home.activeOrder.state]}
                      />
                    </View>
                  </View>
                  <View className="items-end">
                    <AppText className="text-[13px] font-bold text-ink-900">
                      {formatCurrency(home.activeOrder.amount)}
                    </AppText>
                    <AppText className="text-[11px] font-semibold text-brand-600">
                      {t('home.trackOrder')}
                    </AppText>
                  </View>
                </Pressable>
              ) : null}
            </View>

            {coupons.length > 0 ? (
              <View className="mt-4 px-4">
                <View className="mb-3 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <View className="h-4 w-[3px] rounded-full bg-brand-500" />
                    <AppText variant="heading">{t('home.earlyBird')}</AppText>
                  </View>
                  <AppText className="text-[11px] text-ink-400">{t('home.earlyBirdHint')}</AppText>
                </View>
                <CouponStrip coupons={coupons} />
              </View>
            ) : null}

            {sections.map((section) => (
              <View key={section.key} className="px-4">
                <HomeSectionBlock
                  section={section}
                  onSelect={goService}
                  onBook={(service) => goBooking(service.id)}
                />
              </View>
            ))}

            {products.length > 0 ? (
              <View className="mt-6 px-4">
                <View className="mb-3 flex-row items-center gap-2">
                  <View className="h-4 w-[3px] rounded-full bg-brand-500" />
                  <AppText variant="heading">{t('home.sections.products.title')}</AppText>
                </View>
                <ProductGrid
                  services={products}
                  onSelect={goService}
                  onBook={(service) => goBooking(service.id)}
                />
              </View>
            ) : null}

            {home && categories.length === 0 && services.length === 0 ? (
              <EmptyState icon="home-outline" title={t('common.somethingWentWrong')} />
            ) : null}
          </>
        )}
      </ScrollView>

      <Pressable
        onPress={() => router.push(routes.support)}
        accessibilityRole="button"
        accessibilityLabel={t('support.title')}
        className="absolute right-4 h-12 w-12 items-center justify-center rounded-full bg-brand-500"
        style={[{ bottom: 96 }, shadow.floating]}
      >
        <AppIcon name="message-text-outline" size={22} color={colors.white} />
      </Pressable>
    </View>
  );
}
