import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader, catalogPriceColor, useCatalogPrice } from '@/components/catalog-ui';
import { ServiceCard } from '@/components/service-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { serviceHomeIcon } from '@/constants/home-icons';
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

type TabKey = 'content' | 'reviews' | 'pricing';

export default function ServiceDetailScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const priceLabel = useCatalogPrice();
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
  const [failedIconUrl, setFailedIconUrl] = useState<string>();

  const service = serviceQuery.data;
  const category = categoriesQuery.data?.find((item) => item.id === service?.categoryId);
  const reviews = reviewsQuery.data ?? [];
  const claimedCoupons = couponsQuery.data?.items ?? [];
  const related = (servicesQuery.data?.items ?? [])
    .filter((item) => item.id !== service?.id)
    .slice(0, 8);
  const bookingSteps = (service?.bookingStepTexts ?? service?.bookingSteps ?? [])
    .map(tl)
    .filter(Boolean);
  const bannerUri = resolveAssetUrl(service?.images?.[0] || service?.coverImage);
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
        <CatalogHeader title={t('service.detailTitle')} />
        <LoadingBlock height={320} />
      </View>
    );
  }

  if (serviceQuery.isError || !service) {
    return (
      <View className="flex-1 bg-sand-100">
        <CatalogHeader title={t('service.detailTitle')} />
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void serviceQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  const iconUrl = resolveAssetUrl(service.homeShortcutIcon?.trim());
  const remoteIcon = iconUrl && iconUrl !== failedIconUrl ? iconUrl : undefined;
  const titleIcon = remoteIcon
    ? { uri: remoteIcon }
    : serviceHomeIcon(service.code, [service.name.zh, service.name.en].filter(Boolean).join(' '));

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('service.detailTitle')} />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={
              serviceQuery.isRefetching || reviewsQuery.isRefetching || servicesQuery.isRefetching
            }
            onRefresh={refresh}
            tintColor={authColors.teal}
          />
        }
      >
        <LinearGradient
          colors={[authColors.white, authColors.icon]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 24, padding: 16 }}
        >
          {bannerUri ? (
            <ExpoImage
              source={{ uri: bannerUri }}
              contentFit="cover"
              transition={200}
              style={{ width: '100%', aspectRatio: 1.85, borderRadius: 14 }}
            />
          ) : (
            <View
              className="aspect-[1.85] items-center justify-center rounded-2xl"
              style={{ backgroundColor: authColors.icon }}
            >
              <AppIcon name={service.icon || 'wrench'} size={48} color={authColors.teal} />
            </View>
          )}
          <View className="mt-4 flex-row items-center gap-3">
            {titleIcon ? (
              <ExpoImage
                source={titleIcon}
                contentFit="contain"
                cachePolicy="memory-disk"
                onError={remoteIcon ? () => setFailedIconUrl(remoteIcon) : undefined}
                style={{ width: 32, height: 32 }}
              />
            ) : (
              <AppIcon name={service.icon || 'wrench'} size={23} color={authColors.teal} />
            )}
            <View className="flex-1">
              <AppText variant="label" style={{ color: authColors.ink }}>
                {tl(service.name)}
              </AppText>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {[
                  t('product.promise2'),
                  homeQuery.data?.center?.id === service.centerId
                    ? homeQuery.data.center.city
                    : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          </View>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {[
              t('category.available'),
              t('product.warrantyDays', { count: service.warrantyDays ?? 30 }),
            ].map((label) => (
              <View
                key={label}
                className="rounded-full border px-2 py-1"
                style={{ backgroundColor: authColors.tint, borderColor: authColors.line }}
              >
                <AppText className="text-xs" style={{ color: authColors.deep }}>
                  {label}
                </AppText>
              </View>
            ))}
          </View>
          <View className="mt-3 flex-row flex-wrap items-baseline gap-2">
            <AppText className="text-lg font-bold" style={{ color: catalogPriceColor }}>
              {priceLabel(service)}
            </AppText>
            {service.originalPrice && service.originalPrice > service.price ? (
              <AppText className="text-xs text-ink-500 line-through">
                {t('common.rm')} {formatAmount(service.originalPrice)}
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
        </LinearGradient>

        <View className="my-4 flex-row gap-2" accessibilityRole="tablist">
          {tabs.map((item) => {
            const active = item.key === tab;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTab(item.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                className="min-h-[42px] flex-1 items-center justify-center rounded-full border px-1 py-1"
                style={{
                  backgroundColor: active ? authColors.teal : authColors.white,
                  borderColor: active ? authColors.teal : authColors.icon,
                }}
              >
                <AppText
                  className="text-center text-xs font-semibold"
                  style={{ color: active ? authColors.white : authColors.ink }}
                >
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View className="rounded-3xl bg-white p-4">
          {tab === 'content' ? (
            <View className="gap-3">
              <AppText variant="label">{tl(service.summary) || t('product.content')}</AppText>
              <AppText variant="body" tone="muted">
                {tl(service.description)}
              </AppText>
              {service.features.length > 0 ? (
                <View className="gap-2">
                  {service.features.map((feature) => (
                    <View key={tl(feature)} className="flex-row items-center gap-2">
                      <View
                        className="h-8 w-8 items-center justify-center rounded-lg"
                        style={{ backgroundColor: authColors.icon }}
                      >
                        <AppIcon name="check" size={12} color={authColors.teal} />
                      </View>
                      <AppText variant="body" className="flex-1">
                        {tl(feature)}
                      </AppText>
                    </View>
                  ))}
                </View>
              ) : null}
              {bookingSteps.length > 0 ? (
                <View className="gap-2">
                  <AppText variant="label">{t('product.bookingSteps')}</AppText>
                  {bookingSteps.map((step, index) => (
                    <AppText key={index} variant="body" tone="muted">
                      {index + 1}. {step}
                    </AppText>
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
            <View className="gap-3">
              <AppText variant="caption" tone="muted">
                {t('product.reviewsSummary', {
                  rating: (service.rating || 0).toFixed(1),
                  count: service.reviewsCount ?? 0,
                })}
              </AppText>
              {reviews.length === 0 ? (
                <AppText variant="body" tone="muted">
                  {t('product.noReviews')}
                </AppText>
              ) : (
                <View className="gap-4">
                  {reviews.map((review) => (
                    <View key={review.id} className="gap-1">
                      <View className="flex-row items-center justify-between">
                        <AppText variant="label">{review.author || t('orderReview.anonymousAuthor')}</AppText>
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
                      {review.tags?.length ? (
                        <View className="flex-row flex-wrap gap-2">
                          {review.tags.map((tag) => (
                            <AppText key={tag} variant="caption" tone="brand">
                              {t(`orderReview.tags.${tag}`, { defaultValue: tag })}
                            </AppText>
                          ))}
                        </View>
                      ) : null}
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
              )}
            </View>
          ) : null}

          {tab === 'pricing' ? (
            <View className="gap-3">
              <View className="flex-row items-center justify-between">
                <AppText variant="body" tone="muted">
                  {t('product.pricing')}
                </AppText>
                <AppText variant="label">{priceLabel(service)}</AppText>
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
                  {tl(service.warrantyText) ||
                    t('product.warrantyDays', { count: service.warrantyDays ?? 30 })}
                </AppText>
              </View>
              {service.freeInspection ? (
                <AppText variant="caption" tone="muted">
                  {t('service.freeInspection')}
                </AppText>
              ) : null}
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
                  <AppText className="text-[12px] font-semibold" style={{ color: authColors.teal }}>
                    {t('product.viewCategory')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <View className="gap-2">
              {related.map((item) => (
                <ServiceCard
                  key={item.id}
                  service={item}
                  variant="catalog"
                  onPress={() => router.push(routes.service(item.id))}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View
        className="flex-row items-center gap-3 border-t bg-white px-4 pt-2"
        style={{ paddingBottom: insets.bottom + 8, borderColor: authColors.tint }}
      >
        {[
          { label: t('product.phoneConsult'), icon: 'phone-outline', action: callSupport },
          {
            label: t('product.onlineConsult'),
            icon: 'headphones',
            action: () => router.push(routes.support),
          },
        ].map(({ label, icon, action }) => (
          <Pressable
            key={icon}
            onPress={action}
            accessibilityRole="button"
            className="min-h-[44px] shrink items-center justify-center px-1"
          >
            <AppIcon name={icon} size={19} color={authColors.teal} />
            <AppText className="mt-1 text-center text-[10px]" style={{ color: authColors.muted }}>
              {label}
            </AppText>
          </Pressable>
        ))}
        <Pressable
          onPress={book}
          accessibilityRole="button"
          className="flex-[2] overflow-hidden rounded-full"
        >
          <LinearGradient
            colors={['#C53D00', '#D52E2B']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{
              minHeight: 46,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 12,
            }}
          >
            <AppText className="text-center text-sm font-bold text-white">
              {t('service.bookNow')}
            </AppText>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}
