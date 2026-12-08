import { Image as ExpoImage } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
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
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { BRAND_MARK } from '@/constants/brand';
import { colors } from '@/constants/theme';
import { useHome, useServices } from '@/hooks/queries/catalog';
import { useUnreadNotificationCount } from '@/hooks/queries/user';
import { useLocalized } from '@/lib/i18n/use-localized';
import { ORDER_STATE_TONE } from '@/lib/orders';
import { routes } from '@/lib/routes';
import type { Service } from '@/types';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [assistantOpen, setAssistantOpen] = useState(false);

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
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <View
        className="flex-row items-center gap-2 border-b bg-white px-4 pb-3"
        style={{ paddingTop: insets.top + 12, borderColor: authColors.tint }}
      >
        <View className="flex-1 flex-row items-center gap-2">
          <ExpoImage
            source={BRAND_MARK}
            contentFit="contain"
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: authColors.icon,
            }}
          />
          <AppText
            className="shrink text-[19px] font-extrabold"
            numberOfLines={1}
            style={{ color: authColors.ink }}
          >
            Homfix 居巧
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(routes.center)}
          className="max-w-[27%] flex-row items-center gap-1 py-2"
        >
          <AppIcon name="map-marker-outline" size={18} color={authColors.teal} />
          <AppText variant="caption" className="shrink" numberOfLines={1}>
            {home?.center?.city || t('home.locationUnknown')}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.notifications')}
          onPress={() => router.push(routes.notifications)}
          className="h-10 w-8 items-center justify-center"
        >
          <AppIcon name="bell-outline" size={21} color={authColors.teal} />
          {unreadQuery.data ? (
            <View className="absolute right-1 top-1.5 h-2 w-2 rounded-full bg-danger-500" />
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('support.title')}
          onPress={() => router.push(routes.support)}
          className="h-10 w-8 items-center justify-center"
        >
          <AppIcon name="headset" size={21} color={authColors.teal} />
        </Pressable>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={homeQuery.isRefetching || servicesQuery.isRefetching}
            onRefresh={refetchAll}
            tintColor={colors.brand}
          />
        }
      >
        <View className="px-4 pt-4">
          <View className="mb-5 flex-row items-center gap-2 rounded-full bg-white p-1">
            <Pressable
              accessibilityRole="search"
              onPress={() => router.push(routes.search)}
              className="min-w-0 flex-1 flex-row items-center gap-2 px-3 py-3"
            >
              <AppIcon name="magnify" size={19} color={authColors.teal} />
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {t('home.searchPlaceholder')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setAssistantOpen(true)}
              className="flex-row items-center gap-1.5 rounded-full px-3 py-3"
              style={{ backgroundColor: authColors.icon }}
            >
              <AppIcon name="message-processing-outline" size={17} color={authColors.teal} />
              <AppText variant="label" style={{ color: authColors.teal }}>
                {t('home.aiAssistant')}
              </AppText>
            </Pressable>
          </View>
          <View className="mb-4">
            {homeQuery.isLoading ? (
              <LoadingBlock height={158} />
            ) : home?.hero ? (
              <HomeBanner hero={home.hero} onPress={openBanner} />
            ) : null}
          </View>
        </View>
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
            <View className="px-4 pb-2 pt-2">
              <View className="mb-3 flex-row items-center justify-between gap-2">
                <AppText variant="heading">{t('home.commonServices')}</AppText>
                <Pressable
                  onPress={goCategory}
                  accessibilityRole="button"
                  className="flex-row items-center gap-1"
                >
                  <AppText variant="label" style={{ color: authColors.teal }}>
                    {t('home.seeAllServices')}
                  </AppText>
                  <AppIcon name="chevron-right" size={17} color={authColors.teal} />
                </Pressable>
              </View>
              <View className="rounded-3xl bg-white py-2">
                <ShortcutGrid
                  primaryCategories={primaryCategories}
                  shortcuts={shortcuts}
                  categories={categories}
                  onSelect={goService}
                  onSelectCategory={(category) => router.push(routes.categoryDetail(category.id))}
                  onAll={goCategory}
                />
              </View>

              {home?.activeOrder ? (
                <Pressable
                  onPress={() => router.push(routes.order(home.activeOrder!.id))}
                  className="mt-4 flex-row items-center gap-3 rounded-3xl p-3"
                  style={{ backgroundColor: authColors.icon }}
                >
                  <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white">
                    <AppIcon name={home.activeOrder.icon} size={20} color={authColors.teal} />
                  </View>
                  <View className="flex-1">
                    <AppText variant="label">{t('home.activeOrder')}</AppText>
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
                  <View className="flex-row items-center rounded-full bg-white px-2 py-2">
                    <AppText
                      className="text-[11px] font-semibold"
                      style={{ color: authColors.teal }}
                    >
                      {t('home.trackOrder')}
                    </AppText>
                    <AppIcon name="chevron-right" size={15} color={authColors.teal} />
                  </View>
                </Pressable>
              ) : null}
            </View>

            {coupons.length > 0 ? (
              <View className="mt-4 px-4">
                <View className="mb-3 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <AppIcon name="gift-outline" size={21} color={authColors.teal} />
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
                  <View
                    className="h-4 w-[3px] rounded-full"
                    style={{ backgroundColor: authColors.teal }}
                  />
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

      <BottomSheet
        visible={assistantOpen}
        onDismiss={() => setAssistantOpen(false)}
        title={t('diagnosis.title')}
      >
        <View className="gap-2 pb-2">
          {['photo', 'voice'].map((mode) => (
            <Pressable
              key={mode}
              accessibilityRole="button"
              onPress={() => {
                setAssistantOpen(false);
                router.push(routes.diagnosis(mode === 'voice' ? 'voice' : 'photo'));
              }}
              className="flex-row items-center gap-2 rounded-2xl px-3 py-4"
              style={{ backgroundColor: authColors.tint }}
            >
              <AppIcon
                name={mode === 'photo' ? 'camera-outline' : 'microphone-outline'}
                size={19}
                color={authColors.teal}
              />
              <AppText variant="label">{t('diagnosis.' + mode)}</AppText>
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}
