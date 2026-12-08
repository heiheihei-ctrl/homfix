import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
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

import { authColors } from '@/components/auth/login-styles';
import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { applianceRepairGroups, findApplianceRepairService } from '@/constants/appliance-repair';
import { colors } from '@/constants/theme';
import { useCategories, useHome, useServiceReviews, useServices } from '@/hooks/queries/catalog';
import { useCoupons } from '@/hooks/queries/user';
import { formatAmount } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Service } from '@/types';

type DetailTabKey = 'content' | 'reviews' | 'pricing';

const DEFAULT_BANNER_GRADIENT = [authColors.teal, authColors.deep] as const;

/** 二级分类下的服务卡片：纯文字卡片，选中后直接在下方展示该服务并预约 */
function ServiceTile({
  name,
  priceLabel,
  selected,
  onPress,
}: {
  name: string;
  priceLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${priceLabel}`}
      className={`mb-3 items-center justify-center rounded-xl border px-1.5 ${
        selected ? 'border-[#007F8E] bg-[#EAF4F5]' : 'border-[#DDEBED] bg-white'
      }`}
      style={{ width: '31.5%', minHeight: 62, paddingVertical: 8 }}
    >
      <AppText
        className={`text-center text-[12px] leading-4 ${
          selected ? 'font-bold text-[#006D78]' : 'font-medium text-[#142F39]'
        }`}
        numberOfLines={2}
        ellipsizeMode="tail"
      >
        {name}
      </AppText>
      <AppText className="mt-1 text-center text-[11px] font-semibold text-[#006D78]">
        {priceLabel}
      </AppText>
      {selected ? (
        <View className="absolute bottom-0 right-0 h-4 w-4 items-center justify-center rounded-br-xl rounded-tl-md bg-[#007F8E]">
          <AppIcon name="check" size={12} color={colors.white} />
        </View>
      ) : null}
    </Pressable>
  );
}

export default function CategoryDetailScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const params = useLocalSearchParams<{ categoryId: string; serviceId?: string }>();
  const categoryId = params.categoryId;

  const categoriesQuery = useCategories();
  const servicesQuery = useServices();
  const homeQuery = useHome();
  const couponsQuery = useCoupons('unused');
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const allServices = useMemo(() => servicesQuery.data?.items ?? [], [servicesQuery.data]);

  /** 传入二级分类时，页面仍以所属一级分类为根展示全部 tab */
  const root = useMemo(() => {
    const current = categories.find((item) => item.id === categoryId);
    if (!current) return undefined;
    if (!current.parentId) return current;
    return categories.find((item) => item.id === current.parentId) ?? current;
  }, [categories, categoryId]);

  const children = useMemo(
    () => categories.filter((item) => item.parentId === root?.id && item.id !== root?.id),
    [categories, root?.id],
  );

  const servicesByCategory = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const service of allServices) {
      const list = map.get(service.categoryId) ?? [];
      list.push(service);
      map.set(service.categoryId, list);
    }
    return map;
  }, [allServices]);

  // 一级分类自己直接挂了服务时，也作为第一个 tab 展示
  const rootServices = root ? (servicesByCategory.get(root.id) ?? []) : [];
  /** 旧链接带 serviceId 时，直接定位到该服务所在的二级 tab */
  const paramService = allServices.find((item) => item.id === params.serviceId);
  const linkedGroup = applianceRepairGroups.find((group) =>
    group.options.some((option) => option.zh === paramService?.name.zh),
  );
  const showApplianceGroups =
    categoryId === 'repair' && root?.id === 'repair' && (!paramService || !!linkedGroup);
  const tabs = showApplianceGroups
    ? applianceRepairGroups
    : root && rootServices.length > 0
      ? [root, ...children]
      : children;
  const preferredTabId =
    paramService && children.some((item) => item.id === paramService.categoryId)
      ? paramService.categoryId
      : root && categoryId !== root.id && children.some((item) => item.id === categoryId)
        ? categoryId
        : undefined;
  const firstWithServices = tabs.find(
    (item) => (servicesByCategory.get(item.id)?.length ?? 0) > 0,
  )?.id;
  const defaultActiveId = showApplianceGroups
    ? (linkedGroup?.id ?? applianceRepairGroups[0].id)
    : (preferredTabId ?? firstWithServices ?? tabs[0]?.id ?? root?.id ?? '');

  /** 用户点选的 tab；切换一级分类后自动失效，回落到默认 tab */
  const [selection, setSelection] = useState<{ rootId: string; id: string } | null>(null);
  const activeId =
    selection && selection.rootId === root?.id && tabs.some((item) => item.id === selection.id)
      ? selection.id
      : defaultActiveId;

  const activeCategory = tabs.find((item) => item.id === activeId) ?? root;
  const services = activeCategory ? (servicesByCategory.get(activeCategory.id) ?? []) : [];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const linkedService = selection?.rootId === root?.id ? undefined : paramService;
  const applianceGroup = showApplianceGroups
    ? applianceRepairGroups.find((group) => group.id === activeId)
    : undefined;
  const applianceOption =
    applianceGroup?.options.find(
      (option) => option.zh === (selectedId ?? linkedService?.name.zh),
    ) ?? applianceGroup?.options[0];
  const selected = applianceOption
    ? linkedService?.name.zh === applianceOption.zh
      ? linkedService
      : findApplianceRepairService(allServices, applianceOption)
    : (services.find((item) => item.id === (selectedId ?? linkedService?.id)) ?? services[0]);
  const requiresConsultation = !!applianceOption && !selected;
  const reviewsQuery = useServiceReviews(selected?.id);
  const reviews = reviewsQuery.data ?? [];
  const claimedCoupons = couponsQuery.data?.items ?? [];
  const [detailTab, setDetailTab] = useState<DetailTabKey>('content');

  const bannerUri =
    resolveAssetUrl(selected?.images?.[0] || selected?.coverImage) ??
    resolveAssetUrl(root?.bannerUrl) ??
    resolveAssetUrl(root?.imageUrl);
  // 顶部横幅跟随屏幕宽高自适应：窄屏 / 矮屏不会被大图挤占过多空间
  const bannerHeight = Math.max(
    200,
    Math.round(Math.min(screenWidth * 0.62, screenHeight * 0.32, 300)),
  );
  const categoryLabel =
    activeCategory && root && activeCategory.id !== root.id
      ? `${tl(root.name)} · ${tl(activeCategory.name)}`
      : root
        ? tl(root.name)
        : '';

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(routes.home);
  };

  const callSupport = () => {
    const phone = homeQuery.data?.center?.phone;
    if (phone) void Linking.openURL(`tel:${phone}`);
    else router.push(routes.support);
  };

  const refresh = () => {
    void categoriesQuery.refetch();
    void servicesQuery.refetch();
    void couponsQuery.refetch();
  };

  const book = () => {
    if (selected) router.push(routes.booking(selected.id));
    else if (requiresConsultation) router.push(routes.support);
  };

  const priceLabel = (service?: Service) =>
    service
      ? `${t('common.rm')} ${formatAmount(service.price)} ${t('product.from')}`
      : t('product.quoteOnRequest');

  const detailTabs: { key: DetailTabKey; label: string }[] = [
    { key: 'content', label: t('product.content') },
    { key: 'reviews', label: t('product.reviews') },
    { key: 'pricing', label: t('product.pricing') },
  ];

  if (categoriesQuery.isLoading || servicesQuery.isLoading) {
    return (
      <View className="flex-1 bg-[#F3F8F9]">
        <AppBar title={t('product.title')} />
        <LoadingBlock height={320} />
      </View>
    );
  }

  if (categoriesQuery.isError || servicesQuery.isError) {
    return (
      <View className="flex-1 bg-[#F3F8F9]">
        <AppBar title={t('product.title')} />
        <ErrorState message={t('errors.server')} onRetry={refresh} retryLabel={t('common.retry')} />
      </View>
    );
  }

  if (!root) {
    return (
      <View className="flex-1 bg-[#F3F8F9]">
        <AppBar title={t('product.title')} />
        <EmptyState
          icon="magnify-close"
          title={t('category.empty')}
          actionLabel={t('home.shortcuts.all')}
          onAction={() => router.push(routes.category())}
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
              categoriesQuery.isRefetching ||
              servicesQuery.isRefetching ||
              couponsQuery.isRefetching
            }
            onRefresh={refresh}
            tintColor={authColors.teal}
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
                <AppIcon name={root.icon || 'wrench'} size={76} color="rgba(255,255,255,0.55)" />
              </View>
            </LinearGradient>
          )}
          <LinearGradient
            colors={['rgba(3,65,76,0.42)', 'rgba(3,65,76,0)', 'rgba(3,65,76,0.70)']}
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
              className="h-10 w-10 items-center justify-center rounded-full bg-[#03414C]/55"
            >
              <AppIcon name="chevron-left" size={24} color={colors.white} />
            </Pressable>
            <Pressable
              onPress={() => router.push(routes.support)}
              accessibilityRole="button"
              accessibilityLabel={t('product.onlineConsult')}
              className="h-10 w-10 items-center justify-center rounded-full bg-[#03414C]/55"
            >
              <AppIcon name="message-text-outline" size={20} color={colors.white} />
            </Pressable>
          </View>

          <View className="absolute bottom-7 left-5 right-5">
            {categoryLabel ? (
              <AppText className="text-[11px] font-medium text-white/80" numberOfLines={1}>
                {categoryLabel}
              </AppText>
            ) : null}
            <AppText
              className="mt-1 text-[21px] font-extrabold leading-7 text-white"
              numberOfLines={2}
              ellipsizeMode="tail"
            >
              {tl(applianceOption ?? selected?.name ?? root.name)}
            </AppText>
            <View className="mt-3 flex-row items-center gap-2">
              {[
                { icon: 'flash-outline' as const, label: t('product.promise1') },
                { icon: 'map-marker-radius-outline' as const, label: t('product.promise2') },
                { icon: 'shield-check-outline' as const, label: t('product.promise3') },
              ].map((item) => (
                <View
                  key={item.label}
                  className="flex-row items-center gap-1 rounded-full bg-[#03414C]/65 px-2 py-1"
                >
                  <AppIcon name={item.icon} size={11} color={colors.white} />
                  <AppText className="text-[10px] font-semibold text-white">{item.label}</AppText>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View className="-mt-5 rounded-t-[26px] bg-white px-4 pb-5 pt-5">
          <AppText variant="subtitle">{t('product.selectService')}</AppText>

          {tabs.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: 8,
                paddingTop: 12,
                paddingRight: 4,
                flexGrow: showApplianceGroups ? 1 : undefined,
              }}
            >
              {tabs.map((item) => {
                const active = item.id === activeId;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setSelection({ rootId: root.id, id: item.id });
                      setSelectedId(null);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={tl(item.name)}
                    className={`items-center rounded-full border px-3.5 py-2 ${
                      showApplianceGroups ? 'min-w-0 flex-1' : ''
                    } ${active ? 'border-[#007F8E] bg-[#EAF4F5]' : 'border-[#DDEBED] bg-[#F3F8F9]'}`}
                  >
                    <AppText
                      className={`text-center text-[12.5px] ${
                        active ? 'font-bold text-[#007F8E]' : 'text-[#536976] font-medium'
                      }`}
                      numberOfLines={showApplianceGroups ? 2 : 1}
                    >
                      {tl(item.name)}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View className="mt-4 flex-row flex-wrap gap-x-[2.75%]">
            {applianceGroup ? (
              applianceGroup.options.map((option) => (
                <ServiceTile
                  key={option.zh}
                  name={tl(option)}
                  priceLabel={priceLabel(findApplianceRepairService(allServices, option))}
                  selected={option === applianceOption}
                  onPress={() => setSelectedId(option.zh)}
                />
              ))
            ) : services.length === 0 ? (
              <View className="w-full">
                <EmptyState
                  icon="magnify-close"
                  title={t('product.noServices')}
                  description={t('category.empty')}
                />
              </View>
            ) : (
              services.map((service) => (
                <ServiceTile
                  key={service.id}
                  name={tl(service.name)}
                  priceLabel={priceLabel(service)}
                  selected={service.id === selected?.id}
                  onPress={() => setSelectedId(service.id)}
                />
              ))
            )}
          </View>

          {selected ? (
            <>
              <View className="mt-1 flex-row items-center gap-2">
                <View className="flex-row items-center gap-0.5">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <AppIcon
                      key={index}
                      name="star"
                      size={12}
                      color={
                        index < Math.round(selected.rating || 0) ? colors.sun : colors.lineStrong
                      }
                    />
                  ))}
                </View>
                <AppText variant="caption" tone="muted">
                  {t('product.reviewsSummary', {
                    rating: (selected.rating || 0).toFixed(1),
                    count: selected.reviewsCount ?? 0,
                  })}
                </AppText>
              </View>

              <View className="mt-4 flex-row items-end justify-between">
                <View className="flex-row items-end">
                  <AppText className="mb-1 text-[13px] font-bold text-[#B63A13]">
                    {t('common.rm')}
                  </AppText>
                  <AppText className="text-[30px] font-extrabold leading-8 text-[#B63A13]">
                    {formatAmount(selected.price)}
                  </AppText>
                  <AppText className="mb-1 ml-1 text-[12px] font-semibold text-[#536976]">
                    {t('product.from')}
                  </AppText>
                </View>
                {selected.originalPrice && selected.originalPrice > selected.price ? (
                  <AppText className="mb-1 text-[12px] text-[#536976] line-through">
                    {`RM ${formatAmount(selected.originalPrice)}`}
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
                      className="flex-row items-center gap-2 rounded-md border border-[#F0DDA9] bg-[#FFF0CC] px-2 py-1"
                    >
                      <AppText className="text-[10px] font-bold text-[#B63A13]">
                        {`- ${t('common.rm')} ${formatAmount(coupon.value)}`}
                      </AppText>
                      <AppText className="text-[10px] text-[#B63A13]">
                        {t('coupons.minSpend', { amount: formatAmount(coupon.minSpend) })}
                      </AppText>
                    </View>
                  ))}
                </ScrollView>
              ) : null}

              <View className="mt-5 flex-row gap-6 border-b border-[#DDEBED]">
                {detailTabs.map((item) => {
                  const active = item.key === detailTab;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setDetailTab(item.key)}
                      className="items-center pb-2"
                    >
                      <AppText
                        className={`text-[14px] ${
                          active ? 'font-bold text-[#007F8E]' : 'font-medium text-[#536976]'
                        }`}
                      >
                        {item.label}
                      </AppText>
                      <View
                        className={`mt-1.5 h-[2px] w-5 rounded-full ${
                          active ? 'bg-[#007F8E]' : 'bg-transparent'
                        }`}
                      />
                    </Pressable>
                  );
                })}
              </View>

              <View className="pt-4">
                {detailTab === 'content' ? (
                  <View className="gap-3">
                    <AppText variant="body" tone="muted">
                      {tl(selected.description)}
                    </AppText>
                    {selected.features.length > 0 ? (
                      <View className="gap-2">
                        {selected.features.map((feature) => (
                          <View key={tl(feature)} className="flex-row items-center gap-2">
                            <View className="h-5 w-5 items-center justify-center rounded-full bg-[#EAF4F5]">
                              <AppIcon name="check" size={12} color={authColors.teal} />
                            </View>
                            <AppText variant="body" className="flex-1">
                              {tl(feature)}
                            </AppText>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {selected.detailImages?.length ? (
                      <View className="mt-1 gap-2">
                        {selected.detailImages.slice(0, 6).map((image, index) => (
                          <ExpoImage
                            key={`${selected.id}-detail-${index}`}
                            source={{ uri: resolveAssetUrl(image) }}
                            contentFit="cover"
                            style={{ width: '100%', height: 180, borderRadius: 14 }}
                          />
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {detailTab === 'reviews' ? (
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

                {detailTab === 'pricing' ? (
                  <View className="gap-3">
                    <View className="flex-row items-center justify-between">
                      <AppText variant="body" tone="muted">
                        {t('product.pricing')}
                      </AppText>
                      <AppText variant="label">
                        {`${t('common.rm')} ${formatAmount(selected.price)}`}
                      </AppText>
                    </View>
                    <View className="flex-row items-center justify-between">
                      <AppText variant="body" tone="muted">
                        {t('service.duration')}
                      </AppText>
                      <AppText variant="label">
                        {selected.durationMinutes >= 60
                          ? t('common.hours', {
                              count: Math.round(selected.durationMinutes / 60),
                            })
                          : t('common.minutes', { count: selected.durationMinutes })}
                      </AppText>
                    </View>
                    <View className="flex-row items-center justify-between">
                      <AppText variant="body" tone="muted">
                        {t('product.warranty')}
                      </AppText>
                      <AppText variant="label">
                        {t('product.warrantyDays', { count: selected.warrantyDays ?? 30 })}
                      </AppText>
                    </View>
                    <AppText variant="caption" tone="muted">
                      {t('service.freeInspection')}
                    </AppText>
                  </View>
                ) : null}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      <View
        className="absolute bottom-0 left-0 right-0 flex-row items-center gap-2 border-t border-[#DDEBED] bg-white px-3 pt-2.5"
        style={{ paddingBottom: insets.bottom + 10 }}
      >
        <Pressable
          onPress={() => router.push(routes.support)}
          accessibilityRole="button"
          accessibilityLabel={t('product.onlineConsult')}
          className="items-center px-1"
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-[#F3F8F9]">
            <AppIcon name="chat-processing-outline" size={20} color={authColors.deep} />
          </View>
          <AppText className="mt-0.5 text-[10px] text-[#536976]">
            {t('product.onlineConsult')}
          </AppText>
        </Pressable>
        <Pressable
          onPress={callSupport}
          accessibilityRole="button"
          accessibilityLabel={t('product.phoneConsult')}
          className="items-center px-1"
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-[#F3F8F9]">
            <AppIcon name="phone-outline" size={19} color={authColors.deep} />
          </View>
          <AppText className="mt-0.5 text-[10px] text-[#536976]">{t('product.phoneConsult')}</AppText>
        </Pressable>
        <View className="ml-1 flex-1">
          <AppButton
            label={t(requiresConsultation ? 'product.onlineConsult' : 'product.bookWithCoupon')}
            buttonColor={authColors.teal}
            disabled={!selected && !requiresConsultation}
            onPress={book}
          />
        </View>
      </View>
    </View>
  );
}
