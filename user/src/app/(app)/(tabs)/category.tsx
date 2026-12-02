import { Image as ExpoImage } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { BRAND_MARK } from '@/constants/brand';
import { colors, shadow } from '@/constants/theme';
import { useCategories, useServices } from '@/hooks/queries/catalog';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Category, Service } from '@/types';

const SKELETON_KEYS = [0, 1, 2, 3, 4, 5];

interface CategoryGroup {
  /** 一级大分类 */
  root: Category;
  /** 二级分类（包含一级分类自身，和后台配置保持一致） */
  children: Category[];
}

/** 后台「分类管理」的一级 / 二级结构 → 左侧导航 */
function buildGroups(categories: Category[]): CategoryGroup[] {
  const ids = new Set(categories.map((category) => category.id));
  return categories
    .filter((category) => !category.parentId || !ids.has(category.parentId))
    .map((root) => ({
      root,
      children: categories.filter(
        (category) => category.parentId === root.id && category.id !== root.id,
      ),
    }));
}

function ServiceTile({ service, onPress }: { service: Service; onPress: () => void }) {
  const { tl } = useLocalized();
  const name = tl(service.name);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      className="mb-3 items-center"
      style={{ width: '31.5%' }}
    >
      <View
        className="w-full items-center justify-center overflow-hidden rounded-xl"
        style={{ aspectRatio: 1, backgroundColor: '#F6F6F6' }}
      >
        <ExpoImage
          source={BRAND_MARK}
          contentFit="contain"
          style={{ width: '62%', height: '62%' }}
        />
      </View>
      <AppText
        className="mt-1.5 text-center text-[12px] font-semibold text-ink-900"
        numberOfLines={1}
        ellipsizeMode="tail"
        allowFontScaling={false}
      >
        {name}
      </AppText>
    </Pressable>
  );
}

export default function CategoryScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ categoryId?: string }>();

  const categoriesQuery = useCategories();
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const groups = useMemo(() => buildGroups(categories), [categories]);

  // Tab 页常驻，路由参数作为唯一选中来源
  const fallbackId = groups[0]?.root.id;
  const activeId = params.categoryId ?? fallbackId;

  const servicesQuery = useServices();
  const allServices = useMemo(() => servicesQuery.data?.items ?? [], [servicesQuery.data]);

  // 选中一级分类时把其下二级分类的服务一起展示，选中二级分类只看自己
  const activeGroup = groups.find((group) => group.root.id === activeId);
  const subtreeIds = useMemo(() => {
    if (activeGroup) {
      return new Set([activeGroup.root.id, ...activeGroup.children.map((child) => child.id)]);
    }
    return new Set(activeId ? [activeId] : []);
  }, [activeGroup, activeId]);
  const services = useMemo(
    () => allServices.filter((service) => subtreeIds.has(service.categoryId)),
    [allServices, subtreeIds],
  );

  const selectCategory = (id: string) => router.setParams({ categoryId: id });

  return (
    <View className="flex-1 bg-white" style={{ paddingTop: insets.top }}>
      <View className="px-4 pb-2 pt-1">
        <View className="items-center py-2">
          <AppText className="text-[18px] font-extrabold text-ink-900">
            {t('tabs.category')}
          </AppText>
        </View>
        <View className="flex-row items-center gap-2 rounded-full bg-sand-100 px-3 py-2.5">
          <Pressable
            onPress={() => router.push(routes.center)}
            accessibilityRole="button"
            accessibilityLabel={t('home.location')}
            className="flex-row items-center gap-0.5"
          >
            <AppText className="text-[12.5px] font-bold text-ink-900">{t('home.location')}</AppText>
            <AppIcon name="chevron-down" size={14} color={colors.inkMuted} />
          </Pressable>
          <View className="h-4 w-px bg-ink-200" />
          <Pressable
            onPress={() => router.push(routes.search)}
            accessibilityRole="button"
            accessibilityLabel={t('search.title')}
            className="flex-1 flex-row items-center gap-1.5"
          >
            <AppIcon name="magnify" size={16} color={colors.inkMuted} />
            <AppText className="flex-1 text-[12px] text-ink-400" numberOfLines={1}>
              {t('home.searchPlaceholder')}
            </AppText>
          </Pressable>
        </View>
      </View>

      <View className="flex-1 flex-row" style={{ backgroundColor: '#F6F6F6' }}>
        {/* 左侧：大分类 + 二级分类，仅展开当前选中的大分类 */}
        <View style={{ width: 96 }}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 96 }}
          >
            {groups.map((group) => {
              const expanded =
                group.children.length > 0 &&
                (activeId === group.root.id ||
                  group.children.some((child) => child.id === activeId));
              const items = group.children.length > 0 ? [group.root, ...group.children] : [];
              return (
                <View key={group.root.id}>
                  <Pressable
                    onPress={() => selectCategory(group.root.id)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded, selected: activeId === group.root.id }}
                    className="px-3 py-3"
                  >
                    <AppText
                      className={`text-[14px] leading-5 ${
                        expanded || activeId === group.root.id
                          ? 'font-bold text-ink-900'
                          : 'text-ink-500'
                      }`}
                      numberOfLines={2}
                    >
                      {tl(group.root.name)}
                    </AppText>
                  </Pressable>
                  {expanded
                    ? items.map((child) => {
                        const active = child.id === activeId;
                        return (
                          <Pressable
                            key={child.id}
                            onPress={() => selectCategory(child.id)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            className={`border-l-[3px] px-3 py-2.5 ${
                              active ? 'border-brand-500 bg-white' : 'border-transparent'
                            }`}
                          >
                            <AppText
                              className={`text-[13px] leading-[18px] ${
                                active ? 'font-bold text-brand-600' : 'text-ink-600'
                              }`}
                              numberOfLines={2}
                            >
                              {tl(child.name)}
                            </AppText>
                          </Pressable>
                        );
                      })
                    : null}
                </View>
              );
            })}
          </ScrollView>
        </View>

        {/* 右侧：只保留图片 + 文字 */}
        <View className="flex-1 bg-white">
          <ScrollView
            className="flex-1"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 96 }}
            refreshControl={
              <RefreshControl
                refreshing={servicesQuery.isRefetching}
                onRefresh={() => void servicesQuery.refetch()}
                tintColor={colors.brand}
              />
            }
          >
            {servicesQuery.isLoading ? (
              <View className="flex-row flex-wrap gap-x-[2.5%]">
                {SKELETON_KEYS.map((key) => (
                  <View key={key} style={{ width: '31.5%' }} className="mb-3">
                    <LoadingBlock height={92} />
                  </View>
                ))}
              </View>
            ) : servicesQuery.isError ? (
              <ErrorState
                message={t('errors.server')}
                onRetry={() => void servicesQuery.refetch()}
                retryLabel={t('common.retry')}
              />
            ) : services.length === 0 ? (
              <EmptyState icon="magnify-close" title={t('category.empty')} />
            ) : (
              <View className="flex-row flex-wrap gap-x-[2.5%]">
                {services.map((service) => (
                  <ServiceTile
                    key={service.id}
                    service={service}
                    onPress={() => router.push(routes.service(service.id))}
                  />
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      <Pressable
        onPress={() => router.push(routes.support)}
        accessibilityRole="button"
        accessibilityLabel={t('category.contactAction')}
        className="absolute bottom-3 left-3 right-3 flex-row items-center gap-2 rounded-full border border-sky-100 bg-white px-3 py-2"
        style={shadow.card}
      >
        <View className="h-8 w-8 items-center justify-center rounded-full bg-sky-50">
          <AppIcon name="headset" size={18} color={colors.sky} />
        </View>
        <AppText className="flex-1 text-[11.5px] font-semibold text-ink-700" numberOfLines={1}>
          {t('category.contactHint')}
        </AppText>
        <View className="rounded-full border border-sky-500 px-2.5 py-1">
          <AppText className="text-[11px] font-bold text-sky-600">
            {t('category.contactAction')}
          </AppText>
        </View>
      </Pressable>
    </View>
  );
}
