import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { catalogPriceColor } from '@/components/catalog-ui';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import {
  HOME_CASE_IMAGE,
  RemoteImage,
  resolveAssetUrl,
  serviceImageUrl,
} from '@/components/ui/remote-image';
import { ALL_SERVICES_ICON, categoryHomeIcon, serviceHomeIcon } from '@/constants/home-icons';
import { colors } from '@/constants/theme';
import { useClaimCoupon, useCoupons } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { formatAmount, formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';
import type { CaseStudy, Category, HomeData, HomeSection, Service } from '@/types';

const DEFAULT_BANNER_IMAGE = require('../../assets/images/auth-living-room.png');

interface HomeBannerProps {
  hero: HomeData['hero'];
  onPress: () => void;
}

export function HomeBanner({ hero, onPress }: HomeBannerProps) {
  const { t } = useTranslation();
  const image = resolveAssetUrl(hero.imageUrl?.trim());

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('home.heroCta')}
      className="overflow-hidden rounded-[18px]"
      style={{ height: 158, backgroundColor: authColors.tint }}
    >
      <ExpoImage
        source={image ? { uri: image } : DEFAULT_BANNER_IMAGE}
        contentFit="cover"
        contentPosition="right"
        transition={200}
        style={{ width: '100%', height: '100%' }}
      />
    </Pressable>
  );
}

export function CategoryGrid({
  categories,
  onSelect,
}: {
  categories: Category[];
  onSelect: (category: Category) => void;
}) {
  const { tl } = useLocalized();

  return (
    <View className="flex-row flex-wrap">
      {categories.map((category) => {
        const image = resolveAssetUrl(category.imageUrl);
        // 后台上传的图标优先，未配置时使用内置扁平图标
        const localIcon = image
          ? undefined
          : categoryHomeIcon(category.id, `${category.name.zh} ${category.name.en}`);
        const hasIcon = Boolean(localIcon || image);
        return (
          <Pressable
            key={category.id}
            onPress={() => onSelect(category)}
            className="items-center gap-1 py-2"
            style={{ width: '25%' }}
            accessibilityRole="button"
            accessibilityLabel={tl(category.name)}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 54,
                height: 54,
                backgroundColor: hasIcon ? 'transparent' : category.color || colors.brandTint,
              }}
            >
              {localIcon ? (
                <ExpoImage
                  source={localIcon}
                  contentFit="contain"
                  style={{ width: 52, height: 52 }}
                />
              ) : image ? (
                <ExpoImage
                  source={{ uri: image }}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                  style={{ width: 46, height: 46 }}
                />
              ) : category.emoji ? (
                <AppText style={{ fontSize: 26, lineHeight: 32 }}>{category.emoji}</AppText>
              ) : (
                <AppIcon name={category.icon || 'wrench'} size={26} color={colors.brandDark} />
              )}
            </View>
            <AppText
              className="px-0.5 text-center text-[11px] font-semibold leading-[16px] text-ink-700"
              numberOfLines={1}
              ellipsizeMode="tail"
              allowFontScaling={false}
            >
              {tl(category.name)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const SHORTCUT_LABEL_CLASS = 'px-0.5 text-center text-xs font-semibold leading-4 text-ink-900';

function PrimaryCategories({
  categories,
  onSelect,
  itemWidth,
  iconSize,
}: {
  categories: Category[];
  onSelect: (category: Category) => void;
  itemWidth: number;
  iconSize: number;
}) {
  const { tl } = useLocalized();

  return (
    <View className="flex-row">
      {categories.map((category) => {
        const image = resolveAssetUrl(category.imageUrl);
        // 后台上传的图标优先，未配置时使用内置扁平图标
        const localIcon = image
          ? undefined
          : categoryHomeIcon(category.id, `${category.name.zh} ${category.name.en}`);
        const hasIcon = Boolean(localIcon || image);
        return (
          <Pressable
            key={category.id}
            onPress={() => onSelect(category)}
            accessibilityRole="button"
            accessibilityLabel={tl(category.name)}
            className="items-center gap-1 py-2"
            style={{ width: itemWidth }}
          >
            <View
              className="items-center justify-center rounded-2xl"
              style={{
                width: iconSize,
                height: iconSize,
                backgroundColor: hasIcon ? 'transparent' : category.color || colors.brandTint,
              }}
            >
              {localIcon ? (
                <ExpoImage
                  source={localIcon}
                  contentFit="contain"
                  style={{ width: iconSize, height: iconSize }}
                />
              ) : image ? (
                <ExpoImage
                  source={{ uri: image }}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                  style={{ width: iconSize, height: iconSize }}
                />
              ) : category.emoji ? (
                <AppText
                  style={{
                    fontSize: Math.round(iconSize * 0.54),
                    lineHeight: Math.round(iconSize * 0.64),
                  }}
                >
                  {category.emoji}
                </AppText>
              ) : (
                <AppIcon
                  name={category.icon || 'wrench'}
                  size={Math.round(iconSize * 0.52)}
                  color={colors.brandDark}
                />
              )}
            </View>
            <AppText
              className={SHORTCUT_LABEL_CLASS}
              numberOfLines={1}
              ellipsizeMode="tail"
              allowFontScaling={false}
            >
              {tl(category.name)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 金刚区下方快捷入口：按服务名称匹配 emoji，避免同类服务共用同一个分类图标 */
const SHORTCUT_EMOJI: [RegExp, string][] = [
  [/冰箱|fridge|refrigerator/i, '🧊'],
  [/电视|\btv\b|television/i, '📺'],
  [/电脑|computer|laptop/i, '💻'],
  [/灯具|灯|light/i, '💡'],
  [/取暖|heater/i, '♨️'],
  [/地暖|floor heat/i, '🔥'],
  [/燃气|灶|stove|gas/i, '🔥'],
  [/空调|冷气|air ?con/i, '❄️'],
  [/洗衣|washing/i, '🧺'],
  [/热水器|water heater/i, '🚿'],
  [/油烟|hood/i, '🍳'],
  [/马桶|toilet/i, '🚽'],
  [/地漏|洗菜盆|疏通|unclog|drain/i, '🕳️'],
  [/龙头|阀门|faucet|tap/i, '🚰'],
  [/水管|漏水|pipe|leak/i, '🔧'],
  [/开锁|锁|lock/i, '🔑'],
  [/门|窗|door|window/i, '🪟'],
  [/开关|插座|socket|switch/i, '🔌'],
  [/瓷砖|地板|tile|floor/i, '🧱'],
  [/防水|补漏|waterproof/i, '🛡️'],
  [/电路|电|electric|wiring/i, '⚡'],
  [/墙|翻新|wall|renov/i, '🎨'],
  [/桌椅|床柜|家具|furniture/i, '🪑'],
  [/五金|挂件|安装|install/i, '🪝'],
  [/保洁|清洗|沙发|clean|sofa/i, '🧴'],
  [/搬家|moving/i, '🚚'],
];

function shortcutEmoji(service: Service): string | undefined {
  const name = `${service.name.zh ?? ''} ${service.name.en ?? ''}`.toLowerCase();
  return SHORTCUT_EMOJI.find(([pattern]) => pattern.test(name))?.[1];
}

/**
 * 金刚区：第一页顶部为 5 个大分类，下方 14 个服务 + 「全部服务」；
 * 后续页均为 5×4 的服务宫格，最后一格固定「全部服务」。
 */
export function ShortcutGrid({
  primaryCategories,
  shortcuts,
  categories,
  onSelect,
  onSelectCategory,
  onAll,
}: {
  primaryCategories: Category[];
  shortcuts: Service[];
  categories: Category[];
  onSelect: (service: Service) => void;
  onSelectCategory: (category: Category) => void;
  onAll: () => void;
}) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // 用实际测量宽度作为每页宽度，避免外层卡片内边距造成分页与指示器对不上
  const [gridWidth, setGridWidth] = useState(0);
  const pageWidth = Math.max(1, gridWidth || width - 32);
  // 使用实际宽度计算四列，避免百分比取整挤到下一行。
  const cellWidth = Math.max(1, Math.floor(pageWidth / 4));
  const iconSize = Math.max(1, Math.min(60, cellWidth - 8));
  const fallbackIconSize = Math.round(iconSize * 0.52);
  const categoryById = new Map(categories.map((item) => [item.id, item]));

  const firstPageCategories = primaryCategories.slice(0, 4);
  const pages: Service[][] = [];
  let cursor = 0;
  while (cursor < shortcuts.length) {
    const capacity = pages.length === 0 ? 7 - firstPageCategories.length : 7;
    pages.push(shortcuts.slice(cursor, cursor + capacity));
    cursor += capacity;
  }
  if (pages.length === 0) pages.push([]);

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}
        onScroll={(event) => {
          // 滚动过程中实时计算当前页，兼容 Web / 惯性滚动不触发 momentum 的情况
          const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
          const clamped = Math.max(0, Math.min(pages.length - 1, next));
          if (clamped !== page) setPage(clamped);
        }}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
          setPage(Math.max(0, Math.min(pages.length - 1, next)));
        }}
      >
        {pages.map((items, pageIndex) => (
          <View key={pageIndex} style={{ width: pageWidth }}>
            {/* 大分类只出现在第一页，第二页不再重复第一行图标 */}
            {pageIndex === 0 && primaryCategories.length > 0 ? (
              <PrimaryCategories
                categories={firstPageCategories}
                onSelect={onSelectCategory}
                itemWidth={cellWidth}
                iconSize={iconSize}
              />
            ) : null}
            <View className="flex-row flex-wrap">
              {items.map((service) => {
                const category = categoryById.get(service.categoryId);
                const backendIcon = resolveAssetUrl(service.homeShortcutIcon);
                const localIcon = backendIcon
                  ? undefined
                  : serviceHomeIcon(
                      service.code,
                      `${service.name.zh ?? ''} ${service.name.en ?? ''}`,
                    );
                const badge = tl(service.homeShortcutBadgeText) || service.homeShortcutBadge;
                const emoji = shortcutEmoji(service);
                const remoteImage = resolveAssetUrl(service.coverImage || category?.imageUrl);
                const hasIcon = Boolean(backendIcon || localIcon || remoteImage);
                return (
                  <Pressable
                    key={service.id}
                    onPress={() => onSelect(service)}
                    accessibilityRole="button"
                    accessibilityLabel={tl(service.name)}
                    className="items-center gap-1 py-2"
                    style={{ width: cellWidth }}
                  >
                    <View
                      className="items-center justify-center rounded-xl"
                      style={{
                        width: iconSize,
                        height: iconSize,
                        backgroundColor: hasIcon
                          ? 'transparent'
                          : category?.color || colors.brandTint,
                      }}
                    >
                      {backendIcon ? (
                        <ExpoImage
                          source={{ uri: backendIcon }}
                          contentFit="contain"
                          cachePolicy="memory-disk"
                          style={{ width: iconSize, height: iconSize }}
                        />
                      ) : localIcon ? (
                        <ExpoImage
                          source={localIcon}
                          contentFit="contain"
                          style={{ width: iconSize, height: iconSize }}
                        />
                      ) : remoteImage ? (
                        <ExpoImage
                          source={{ uri: remoteImage }}
                          contentFit="contain"
                          cachePolicy="memory-disk"
                          style={{ width: iconSize, height: iconSize }}
                        />
                      ) : emoji ? (
                        <AppText style={{ fontSize: fallbackIconSize, lineHeight: iconSize }}>
                          {emoji}
                        </AppText>
                      ) : category?.emoji ? (
                        <AppText style={{ fontSize: fallbackIconSize, lineHeight: iconSize }}>
                          {category.emoji}
                        </AppText>
                      ) : (
                        <AppIcon
                          name={category?.icon || 'wrench'}
                          size={fallbackIconSize}
                          color={colors.brandDark}
                        />
                      )}
                      {badge ? (
                        <View className="absolute -top-1.5 right-0 rounded-full bg-danger-500 px-1.5 py-[1px]">
                          <AppText className="text-[8.5px] font-bold text-white">
                            {badge}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText
                      className={SHORTCUT_LABEL_CLASS}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      allowFontScaling={false}
                    >
                      {tl(service.name)}
                    </AppText>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={onAll}
                accessibilityRole="button"
                accessibilityLabel={t('home.shortcuts.all')}
                className="items-center gap-1 py-2"
                style={{ width: cellWidth }}
              >
                <ExpoImage
                  source={ALL_SERVICES_ICON}
                  contentFit="contain"
                  style={{ width: iconSize, height: iconSize }}
                />
                <AppText
                  className={SHORTCUT_LABEL_CLASS}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {t('home.shortcuts.all')}
                </AppText>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 ? (
        <View className="mt-1 flex-row items-center justify-center gap-1.5">
          {pages.map((_, index) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`第 ${index + 1} 页`}
              onPress={() => {
                setPage(index);
                scrollRef.current?.scrollTo({ x: index * pageWidth, animated: true });
              }}
              hitSlop={6}
            >
              <View
                style={{
                  width: index === page ? 16 : 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: index === page ? colors.brand : colors.lineStrong,
                }}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function SectionHeader({ sectionKey }: { sectionKey: string }) {
  const { t } = useTranslation();
  const key = sectionKey.toLowerCase();
  const title = t(`home.sections.${key}.title`, { defaultValue: sectionKey });
  const badge = t(`home.sections.${key}.badge`, { defaultValue: '' });
  const hint = t(`home.sections.${key}.hint`, { defaultValue: '' });

  return (
    <View className="mb-3">
      <View className="flex-row items-center gap-2">
        <AppText
          className="shrink text-[17px] font-extrabold leading-6 text-ink-900"
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {title}
        </AppText>
        {badge ? (
          <View className="shrink-0 rounded-full bg-[#FFF0B5] px-2 py-0.5">
            <AppText className="text-[10px] font-semibold text-[#805614]" numberOfLines={1}>
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>
      {hint ? (
        <AppText
          className="mt-0.5 text-[10.5px] leading-4 text-ink-400"
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

interface HomeServiceGridProps {
  services: Service[];
  onSelect: (service: Service) => void;
  onBook?: (service: Service) => void;
  showPricing?: boolean;
}

export function ProductGrid({
  services,
  onSelect,
  onBook,
  showPricing = true,
}: HomeServiceGridProps) {
  const { t } = useTranslation();
  const { tl } = useLocalized();

  return (
    <View className="flex-row flex-wrap justify-between" style={{ rowGap: 10 }}>
      {services.map((service) => {
        const image =
          resolveAssetUrl(service.coverImage || service.images?.[0]) ?? serviceImageUrl(service.id);
        const name = tl(service.name);
        const original = service.originalPrice ?? 0;

        return (
          <View key={service.id} className="rounded-2xl bg-white p-2" style={{ width: '48.5%' }}>
            <Pressable
              onPress={() => onSelect(service)}
              accessibilityRole="button"
              accessibilityLabel={name}
              className="flex-1 gap-1.5"
            >
              <View className={showPricing ? 'aspect-[1.35]' : 'aspect-[1.55]'}>
                <RemoteImage uri={image} height="100%" borderRadius={10} />
              </View>
              <AppText
                className="text-[13px] font-bold leading-[17px]"
                style={{ color: authColors.ink }}
                numberOfLines={2}
              >
                {name}
              </AppText>
              {showPricing ? (
                <>
                  <AppText
                    className="text-[11px] leading-4"
                    style={{ color: authColors.muted }}
                    numberOfLines={2}
                  >
                    {tl(service.summary)}
                  </AppText>
                  <View className="mt-auto flex-row flex-wrap items-baseline gap-x-1.5">
                    <AppText className="text-[15px] font-bold" style={{ color: catalogPriceColor }}>
                      {formatCurrency(service.price)}
                    </AppText>
                    {original > service.price ? (
                      <AppText
                        className="text-[10px] line-through"
                        style={{ color: authColors.muted }}
                      >
                        {formatCurrency(original)}
                      </AppText>
                    ) : null}
                  </View>
                </>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => (onBook ?? onSelect)(service)}
              accessibilityRole="button"
              accessibilityLabel={`${t('service.bookNow')} ${name}`}
              className="mt-2 overflow-hidden rounded-full"
            >
              <LinearGradient
                colors={['#C53D00', '#D52E2B']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  minHeight: 34,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 6,
                  paddingVertical: 4,
                }}
              >
                <AppText className="text-center text-xs font-bold text-white">
                  {t('service.bookNow')}
                </AppText>
              </LinearGradient>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export function HomeSectionBlock({
  section,
  onSelect,
  onBook,
}: {
  section: HomeSection;
  onSelect: (service: Service) => void;
  onBook?: (service: Service) => void;
}) {
  const isFeature = section.style === 'feature';

  return (
    <View
      className={isFeature ? 'mt-4 rounded-[22px] p-3' : 'mt-5'}
      style={isFeature ? { backgroundColor: authColors.icon } : undefined}
    >
      <SectionHeader sectionKey={section.key} />
      <ProductGrid
        services={section.services.slice(0, 6)}
        onSelect={onSelect}
        onBook={onBook}
        showPricing={!isFeature}
      />
    </View>
  );
}

export function CouponStrip({ coupons }: { coupons: HomeData['coupons'] }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const claimCoupon = useClaimCoupon();
  /** 已领取的券（含已使用/已过期），用于判断首页发放中的券是否已被当前用户领取 */
  const claimedQuery = useCoupons();
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [justClaimed, setJustClaimed] = useState<string[]>([]);

  const claimedKeys = new Set<string>(justClaimed);
  for (const item of claimedQuery.data?.items ?? []) {
    claimedKeys.add(item.id);
    claimedKeys.add(item.code);
  }
  const isClaimed = (coupon: HomeData['coupons'][number]) =>
    claimedKeys.has(coupon.id) || claimedKeys.has(coupon.code);

  const claim = async (coupon: HomeData['coupons'][number]) => {
    if (claimingId) return;
    if (isClaimed(coupon)) {
      // 已领取过：不再重复领取，直接进入我的优惠券
      router.push(routes.coupons);
      return;
    }
    setClaimingId(coupon.id);
    try {
      await claimCoupon.mutateAsync(coupon.id);
      setJustClaimed((prev) => [...prev, coupon.id, coupon.code]);
      toast(t('coupons.claimed'));
    } catch (cause) {
      toast(getApiErrorMessage(cause));
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, paddingRight: 4 }}
    >
      {coupons.map((coupon) => {
        const claiming = claimingId === coupon.id;
        const claimed = isClaimed(coupon);
        return (
          <Pressable
            key={coupon.id}
            style={{ backgroundColor: coupon.value >= 10 ? '#FFF2D6' : authColors.icon }}
            onPress={() => void claim(coupon)}
            disabled={claimingId !== null}
            accessibilityRole="button"
            accessibilityState={{ disabled: claimingId !== null, busy: claiming }}
            accessibilityLabel={
              claimed
                ? `${t('coupons.claimedBadge')} ${tl(coupon.title)}`
                : `${t('home.claimNow')} ${tl(coupon.title)}`
            }
            className={`w-[156px] overflow-hidden rounded-2xl p-3 ${
              claimed ? 'opacity-50' : ''
            } ${!claimed && claimingId !== null && !claiming ? 'opacity-60' : ''}`}
          >
            <View className="self-start rounded-full bg-amber-100 px-2 py-0.5">
              <AppText className="text-[10px] font-bold text-amber-700" numberOfLines={1}>
                {t('coupons.limited')}
              </AppText>
            </View>
            <View className="absolute right-3 top-4">
              <AppIcon
                name={coupon.value >= 10 ? 'gift-outline' : 'ticket-percent-outline'}
                size={29}
                color={coupon.value >= 10 ? '#A96A12' : authColors.teal}
              />
            </View>
            <View className="mt-3 flex-row items-end">
              <AppText className="text-[11px] font-bold" style={{ color: authColors.teal }}>
                RM
              </AppText>
              <AppText
                className="ml-0.5 text-[24px] font-bold leading-7"
                style={{ color: authColors.teal }}
              >
                {formatAmount(coupon.value)}
              </AppText>
            </View>
            <AppText className="mt-0.5 text-[10px] text-ink-400" numberOfLines={1}>
              {coupon.minSpend > 0
                ? t('coupons.minSpend', { amount: formatAmount(coupon.minSpend) })
                : t('coupons.voucher')}
            </AppText>
            <View
              className="mt-2 flex-row items-center justify-center rounded-full py-2"
              style={{ backgroundColor: claimed ? authColors.tint : authColors.teal }}
            >
              <AppText
                className={`text-[11px] font-bold ${claimed ? 'text-ink-500' : 'text-white'}`}
              >
                {claimed
                  ? t('coupons.claimedBadge')
                  : claiming
                    ? t('coupons.claiming')
                    : t('coupons.claim')}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ServiceStrip({
  services,
  onSelect,
}: {
  services: Service[];
  onSelect: (service: Service) => void;
}) {
  const { t } = useTranslation();
  const { tl } = useLocalized();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12, paddingRight: 4 }}
    >
      {services.map((service) => (
        <Pressable
          key={service.id}
          onPress={() => onSelect(service)}
          accessibilityRole="button"
          accessibilityLabel={tl(service.name)}
          className="w-[156px] overflow-hidden rounded-xl border border-ink-100 bg-white"
          style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}
        >
          <View>
            <RemoteImage
              uri={
                resolveAssetUrl(service.coverImage || service.images?.[0]) ??
                serviceImageUrl(service.id)
              }
              height={96}
              borderRadius={0}
            />
            <View className="absolute bottom-1.5 right-1.5 rounded-full bg-white/90 px-1.5 py-0.5">
              <AppText className="text-[9px] font-semibold text-brand-700">
                {t('home.whyVerified')}
              </AppText>
            </View>
          </View>
          <View className="gap-1 p-2.5">
            <AppText className="text-[12px] font-semibold text-ink-900" numberOfLines={1}>
              {tl(service.name)}
            </AppText>
            <AppText className="text-[14px] font-bold text-brand-600">
              {service.price > 0 ? formatCurrency(service.price) : t('common.free')}
            </AppText>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function CaseStrip({ cases }: { cases: CaseStudy[] }) {
  const { tl } = useLocalized();
  const router = useRouter();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12, paddingRight: 4 }}
    >
      {cases.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => router.push(routes.caseStudy(item.id))}
          className="w-[220px] overflow-hidden rounded-3xl border border-ink-100 bg-white"
        >
          <RemoteImage uri={HOME_CASE_IMAGE} height={96} borderRadius={0} />
          <View className="p-3">
            <AppText className="text-[13px] font-semibold text-ink-900" numberOfLines={1}>
              {tl(item.title)}
            </AppText>
            <AppText className="mt-1 text-[11px] leading-4 text-ink-500" numberOfLines={2}>
              {tl(item.description)}
            </AppText>
            <View className="mt-2 flex-row items-center justify-between">
              <AppText className="text-[13px] font-bold text-brand-600">
                {formatCurrency(item.cost)}
              </AppText>
              <AppText className="text-[10px] text-ink-400">{tl(item.duration)}</AppText>
            </View>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
