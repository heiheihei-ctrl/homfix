import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { colors } from '@/constants/theme';
import {
  useCategories,
  useHome,
  useService,
  useServiceReviews,
  useServices,
} from '@/hooks/queries/catalog';
import { useCoupons } from '@/hooks/queries/user';
import { formatAmount } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Service } from '@/types';

type TabKey = 'content' | 'reviews' | 'pricing';

const DEFAULT_BANNER_GRADIENT = ['#2E8B57', '#1C5838'] as const;

/** 同类服务卡片：只在服务详情底部做推荐，不干扰当前服务的浏览与预约 */
function RelatedServiceCard({
  service,
  name,
  onPress,
}: {
  service: Service;
  name: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      className="w-[136px] rounded-xl border border-ink-100 bg-white p-3"
    >
      <AppText className="text-[12px] font-semibold text-ink-900" numberOfLines={2}>
        {name}
      </AppText>
      <AppText className="mt-1 text-[12px] font-bold text-danger-500">
        {`RM ${formatAmount(service.price)}`}
      </AppText>
    </Pressable>
  );
}

export default function ServiceDetailScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const params = useLocalSearchParams<{ serviceId: string }>();
  const serviceId = params.serviceId;

  const serviceQuery = useService(serviceId);
  const categoriesQuery = useCategories();
  const servicesQuery = useServices(
    serviceQuery.data ? { categoryId: serviceQuery.data.categoryId } : undefined,
  );
  const homeQuery = useHome();
  const couponsQuery = useCoupons('unused');
  const reviewsQuery = useServiceReviews(serviceId);
  const [tab, setTab] = useState<TabKey>('content');

  const service = serviceQuery.data;
  const categories = categoriesQuery.data ?? [];
  const category = categories.find((item) => item.id === service?.categoryId);
  const parentCategory = category?.parentId
    ? categories.find((item) => item.id === category.parentId)
    : undefined;
  const reviews = reviewsQuery.data ?? [];
  const claimedCoupons = couponsQuery.data?.items ?? [];
  const related = (servicesQuery.data?.items ?? [])
    .filter((item) => item.id !== service?.id)
    .slice(0, 8);
  const bannerUri = resolveAssetUrl(service?.images?.[0] || service?.coverImage);
  // 顶部横幅跟随屏幕宽高自适应：窄屏 / 矮屏不会被大图挤占过多空间
  const bannerHeight = Math.max(
    200,
    Math.round(Math.min(screenWidth * 0.62, screenHeight * 0.32, 300)),
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(routes.home);
  };

  const callSupport = () => {
    const phone = homeQuery.data?.center?.phone;
    if (phone) void Linking.openURL(`tel:${phone}`);
    else router.push(routes.support);
  };

  const book = () => {
    if (service) router.push(routes.booking(service.id));
  };

  const refresh = () => {
    void serviceQuery.refetch();
    void reviewsQuery.refetch();
    void servicesQuery.refetch();
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'content', label: t('product.content') },
    { key: 'reviews', label: t('product.reviews') },
    { key: 'pricing', label: t('product.pricing') },
  ];

  if (serviceQuery.isLoading) {
    return (
      <View className="flex-1 bg-sand-100">
        <AppBar title={t('service.detailTitle')} />
        <LoadingBlock height={320} />
      </View>
    );
  }

  if (serviceQuery.isError || !service) {
    return (
      <View className="flex-1 bg-sand-100">
        <AppBar title={t('service.detailTitle')} />
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void serviceQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 132 }}
        refreshControl={
          <RefreshControl
            refreshing={
              serviceQuery.isRefetching ||
              reviewsQuery.isRefetching ||
              servicesQuery.isRefetching
            }
            onRefresh={refresh}
            tintColor={colors.brand}
          />
        }
      >
        <View style={{ height: bannerHeight }}>
          {bannerUri ? (
            <ExpoImage
              source={{ uri: bannerUri }}
              contentFit="cover"
              transition={200}
              style={{ width: '100%', height: '100%' }}
            />
          ) : (
            <LinearGradient
              colors={DEFAULT_BANNER_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ width: '100%', height: '100%' }}
            >
              <View className="flex-1 items-center justify-center">
                <AppIcon
                  name={service.icon || 'wrench'}
                  size={76}
                  color="rgba(255,255,255,0.55)"
                />
              </View>
            </LinearGradient>
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']}
            locations={[0, 0.45, 1]}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            pointerEvents="none"
          />

          <View
            className="absolute left-4 right-4 flex-row items-center justify-between"
            style={{ top: insets.top + 8 }}
          >
            <Pressable
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              className="h-10 w-10 items-center justify-center rounded-full bg-black/30"
            >
              <AppIcon name="chevron-left" size={24} color={colors.white} />
            </Pressable>
            <Pressable
              onPress={() => router.push(routes.support)}
              accessibilityRole="button"
              accessibilityLabel={t('product.onlineConsult')}
              className="h-10 w-10 items-center justify-center rounded-full bg-black/30"
            >
              <AppIcon name="message-text-outline" size={20} color={colors.white} />
            </Pressable>
          </View>

          <View className="absolute bottom-7 left-5 right-5">
            {category ? (
              <AppText className="text-[11px] font-medium text-white/80" numberOfLines={1}>
                {parentCategory
                  ? `${tl(parentCategory.name)} · ${tl(category.name)}`
                  : tl(category.name)}
              </AppText>
            ) : null}
            <AppText
              className="mt-1 text-[21px] font-extrabold leading-7 text-white"
              numberOfLines={2}
              ellipsizeMode="tail"
            >
              {tl(service.name)}
            </AppText>
            <View className="mt-3 flex-row items-center gap-2">
              {[
                { icon: 'flash-outline' as const, label: t('product.promise1') },
                { icon: 'map-marker-radius-outline' as const, label: t('product.promise2') },
                { icon: 'shield-check-outline' as const, label: t('product.promise3') },
              ].map((item) => (
                <View
                  key={item.label}
                  className="flex-row items-center gap-1 rounded-full bg-white/20 px-2 py-1"
                >
                  <AppIcon name={item.icon} size={11} color={colors.white} />
                  <AppText className="text-[10px] font-semibold text-white">{item.label}</AppText>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View className="-mt-5 rounded-t-[26px] bg-white px-4 pb-5 pt-5">
          <View className="flex-row items-center gap-2">
            <View className="flex-row items-center gap-0.5">
              {Array.from({ length: 5 }).map((_, index) => (
                <AppIcon
                  key={index}
                  name="star"
                  size={12}
                  color={
                    index < Math.round(service.rating || 0) ? colors.sun : colors.lineStrong
                  }
                />
              ))}
            </View>
            <AppText variant="caption" tone="muted">
              {t('product.reviewsSummary', {
                rating: (service.rating || 0).toFixed(1),
                count: service.reviewsCount ?? 0,
              })}
            </AppText>
          </View>

          <View className="mt-4 flex-row items-end justify-between">
            <View className="flex-row items-end">
              <AppText className="mb-1 text-[13px] font-bold text-danger-500">
                {t('common.rm')}
              </AppText>
              <AppText className="text-[30px] font-extrabold leading-8 text-danger-500">
                {formatAmount(service.price)}
              </AppText>
              <AppText className="mb-1 ml-1 text-[12px] font-semibold text-ink-400">
                {t('product.from')}
              </AppText>
            </View>
            {service.originalPrice && service.originalPrice > service.price ? (
              <AppText className="mb-1 text-[12px] text-ink-400 line-through">
                {`RM ${formatAmount(service.originalPrice)}`}
              </AppText>
            ) : null}
          </View>

          {claimedCoupons.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingTop: 12 }}
            >
              {claimedCoupons.map((coupon) => (
                <View
                  key={coupon.id}
                  className="flex-row items-center gap-2 rounded-md border border-danger-500/40 bg-danger-50 px-2 py-1"
                >
                  <AppText className="text-[10px] font-bold text-danger-500">
                    {`- ${t('common.rm')} ${formatAmount(coupon.value)}`}
                  </AppText>
                  <AppText className="text-[10px] text-danger-500">
                    {t('coupons.minSpend', { amount: formatAmount(coupon.minSpend) })}
                  </AppText>
                </View>
              ))}
            </ScrollView>
          ) : null}

          <View className="mt-5 flex-row gap-6 border-b border-ink-100">
            {tabs.map((item) => {
              const active = item.key === tab;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setTab(item.key)}
                  className="items-center pb-2"
                >
                  <AppText
                    className={`text-[14px] ${
                      active ? 'font-bold text-brand-600' : 'font-medium text-ink-500'
                    }`}
                  >
                    {item.label}
                  </AppText>
                  <View
                    className={`mt-1.5 h-[2px] w-5 rounded-full ${
                      active ? 'bg-brand-500' : 'bg-transparent'
                    }`}
                  />
                </Pressable>
              );
            })}
          </View>

          <View className="pt-4">
            {tab === 'content' ? (
              <View className="gap-3">
                <AppText variant="body" tone="muted">
                  {tl(service.description)}
                </AppText>
                {service.features.length > 0 ? (
                  <View className="gap-2">
                    {service.features.map((feature) => (
                      <View key={tl(feature)} className="flex-row items-center gap-2">
                        <View className="h-5 w-5 items-center justify-center rounded-full bg-brand-50">
                          <AppIcon name="check" size={12} color={colors.brand} />
                        </View>
                        <AppText variant="body" className="flex-1">
                          {tl(feature)}
                        </AppText>
                      </View>
                    ))}
                  </View>
                ) : null}
                {service.detailImages?.length ? (
                  <View className="mt-1 gap-2">
                    {service.detailImages.slice(0, 6).map((image, index) => (
                      <ExpoImage
                        key={`${service.id}-detail-${index}`}
                        source={{ uri: resolveAssetUrl(image) }}
                        contentFit="cover"
                        style={{ width: '100%', height: 180, borderRadius: 14 }}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {tab === 'reviews' ? (
              reviews.length === 0 ? (
                <AppText variant="body" tone="muted">
                  {t('product.noReviews')}
                </AppText>
              ) : (
                <View className="gap-4">
                  {reviews.map((review) => (
                    <View key={review.id} className="gap-1">
                      <View className="flex-row items-center justify-between">
                        <AppText variant="label">{review.author}</AppText>
                        <View className="flex-row items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, index) => (
                            <AppIcon
                              key={index}
                              name="star"
                              size={11}
                              color={index < review.rating ? colors.sun : colors.lineStrong}
                            />
                          ))}
                        </View>
                      </View>
                      <AppText variant="caption" tone="muted">
                        {tl(review.comment)}
                      </AppText>
                      {review.photos?.length ? (
                        <View className="mt-1 flex-row gap-2">
                          {review.photos.slice(0, 3).map((photo, photoIndex) => (
                            <ExpoImage
                              key={`${review.id}-${photoIndex}`}
                              source={{ uri: resolveAssetUrl(photo) }}
                              style={{ width: 56, height: 56, borderRadius: 10 }}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              )
            ) : null}

            {tab === 'pricing' ? (
              <View className="gap-3">
                <View className="flex-row items-center justify-between">
                  <AppText variant="body" tone="muted">
                    {t('product.pricing')}
                  </AppText>
                  <AppText variant="label">
                    {`${t('common.rm')} ${formatAmount(service.price)}`}
                  </AppText>
                </View>
                <View className="flex-row items-center justify-between">
                  <AppText variant="body" tone="muted">
                    {t('service.duration')}
                  </AppText>
                  <AppText variant="label">
                    {service.durationMinutes >= 60
                      ? t('common.hours', {
                          count: Math.round(service.durationMinutes / 60),
                        })
                      : t('common.minutes', { count: service.durationMinutes })}
                  </AppText>
                </View>
                <View className="flex-row items-center justify-between">
                  <AppText variant="body" tone="muted">
                    {t('product.warranty')}
                  </AppText>
                  <AppText variant="label">
                    {t('product.warrantyDays', { count: service.warrantyDays ?? 30 })}
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted">
                  {t('service.freeInspection')}
                </AppText>
              </View>
            ) : null}
          </View>

          {related.length > 0 ? (
            <View className="mt-6">
              <View className="mb-2 flex-row items-center justify-between">
                <AppText variant="subtitle">{t('product.related')}</AppText>
                {category ? (
                  <Pressable
                    onPress={() => router.push(routes.categoryDetail(category.id))}
                    accessibilityRole="button"
                    accessibilityLabel={t('product.viewCategory')}
                    hitSlop={8}
                  >
                    <AppText className="text-[12px] font-semibold text-brand-600">
                      {t('product.viewCategory')}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingRight: 4 }}
              >
                {related.map((item) => (
                  <RelatedServiceCard
                    key={item.id}
                    service={item}
                    name={tl(item.name)}
                    onPress={() => router.push(routes.service(item.id))}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View
        className="absolute bottom-0 left-0 right-0 flex-row items-center gap-2 border-t border-ink-100 bg-white px-3 pt-2.5"
        style={{ paddingBottom: insets.bottom + 10 }}
      >
        <Pressable
          onPress={() => router.push(routes.support)}
          accessibilityRole="button"
          accessibilityLabel={t('product.onlineConsult')}
          className="items-center px-1"
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-sand-100">
            <AppIcon name="chat-processing-outline" size={20} color={colors.brandDark} />
          </View>
          <AppText className="mt-0.5 text-[10px] text-ink-500">
            {t('product.onlineConsult')}
          </AppText>
        </Pressable>
        <Pressable
          onPress={callSupport}
          accessibilityRole="button"
          accessibilityLabel={t('product.phoneConsult')}
          className="items-center px-1"
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-sand-100">
            <AppIcon name="phone-outline" size={19} color={colors.brandDark} />
          </View>
          <AppText className="mt-0.5 text-[10px] text-ink-500">{t('product.phoneConsult')}</AppText>
        </Pressable>
        <View className="ml-1 flex-1">
          <AppButton label={t('service.bookNow')} onPress={book} />
        </View>
      </View>
    </View>
  );
}
