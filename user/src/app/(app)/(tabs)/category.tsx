import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { serviceHomeIcon } from '@/constants/home-icons';
import { useCategories, useHome, useServices } from '@/hooks/queries/catalog';
import { useUnreadNotificationCount } from '@/hooks/queries/user';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Category, Service } from '@/types';

const SIDEBAR_MAX_WIDTH = 108;
const TILE_BACKGROUND = '#F0F6F7';
const TILE_WIDTH = '48%';
const TILE_ICON_SIZE = 40;
const GRID_GAP = { columnGap: '3%', rowGap: 8 } as const;
const SKELETON_KEYS = [0, 1, 2, 3];

function categoryGroups(categories: Category[]) {
  const ids = new Set(categories.map((category) => category.id));
  return categories
    .filter(({ id, parentId }) => !parentId || !ids.has(parentId) || parentId === id)
    .map((root) => ({
      root,
      children: categories.filter(({ id, parentId }) => id !== root.id && parentId === root.id),
    }));
}

function ServiceTile({ service, onPress }: { service: Service; onPress: () => void }) {
  const { label: tl } = useLocalized();
  const name = tl(service.name);
  const localIcon = serviceHomeIcon(
    service.code ?? service.id,
    `${service.name.zh} ${service.name.en}`,
  );
  const iconUrl = resolveAssetUrl(service.homeShortcutIcon);
  const icon = iconUrl ? { uri: iconUrl } : localIcon;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      className="active:opacity-80"
      onPress={onPress}
      style={styles.tile}
    >
      <View style={styles.tileContent}>
        <View style={styles.iconSlot}>
          {icon ? (
            <Image source={icon} contentFit="contain" style={styles.icon} />
          ) : (
            <AppIcon
              name={service.icon || 'wrench-outline'}
              size={TILE_ICON_SIZE}
              color={authColors.teal}
            />
          )}
        </View>
        <AppText variant="caption" style={styles.tileLabel}>
          {name}
        </AppText>
      </View>
    </Pressable>
  );
}

function CategoryHeader({ city }: { city?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useUnreadNotificationCount().data;

  return (
    <>
      <View
        className="flex-row items-center gap-2 border-b bg-white px-4 pb-3"
        style={{ borderColor: authColors.tint, paddingTop: insets.top + 12 }}
      >
        <AppText variant="heading" className="min-w-0 flex-1" style={{ color: authColors.ink }}>
          {t('category.title')}
        </AppText>
        {city ? (
          <View className="max-w-[30%] flex-row items-center gap-1">
            <AppIcon name="map-marker-outline" size={16} color={authColors.teal} />
            <AppText variant="caption" className="shrink" numberOfLines={1}>
              {city}
            </AppText>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.notifications')}
          onPress={() => router.push(routes.notifications)}
          className="h-10 w-8 items-center justify-center"
        >
          <AppIcon name="bell-outline" size={20} color={authColors.teal} />
          {unread ? (
            <View className="absolute right-1 top-1.5 h-1.5 w-1.5 rounded-full bg-danger-500" />
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('support.title')}
          onPress={() => router.push(routes.support)}
          className="h-10 w-8 items-center justify-center"
        >
          <AppIcon name="headphones" size={20} color={authColors.teal} />
        </Pressable>
      </View>
      <View className="px-4 py-3" style={{ backgroundColor: authColors.backdrop }}>
        <View
          className="flex-row items-center rounded-full p-1"
          style={{ backgroundColor: authColors.tint }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.title')}
            onPress={() => router.push(routes.search)}
            className="min-h-[40px] flex-1 flex-row items-center gap-2 px-3"
          >
            <AppIcon name="magnify" size={18} color={authColors.teal} />
            <AppText
              variant="caption"
              className="shrink"
              numberOfLines={1}
              style={{ color: authColors.muted }}
            >
              {t('category.searchPlaceholder')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(routes.assistant)}
            className="min-h-[40px] flex-row items-center justify-center gap-1.5 rounded-full px-3"
            style={{ backgroundColor: authColors.icon }}
          >
            <AppIcon name="message-processing-outline" size={17} color={authColors.teal} />
            <AppText variant="label" style={{ color: authColors.teal }}>
              {t('category.askAi')}
            </AppText>
          </Pressable>
        </View>
      </View>
    </>
  );
}

function CategoryNavItem({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className="min-h-[60px] w-full items-center justify-center rounded-2xl px-2"
      style={{ backgroundColor: active ? authColors.teal : 'transparent' }}
    >
      <AppText
        variant="caption"
        className="w-full text-center"
        style={{ color: active ? authColors.white : authColors.ink }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

export default function CategoryScreen() {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const { categoryId } = useLocalSearchParams<{ categoryId?: string }>();
  const home = useHome().data;
  const categoriesQuery = useCategories();
  const servicesQuery = useServices();
  const groups = categoryGroups(categoriesQuery.data ?? []);
  const services = servicesQuery.data?.items ?? [];
  const servicesByCategory = new Map<string, Service[]>();
  for (const service of services) {
    const list = servicesByCategory.get(service.categoryId) ?? [];
    list.push(service);
    servicesByCategory.set(service.categoryId, list);
  }
  const assignedIds = new Set<string>();
  const navigation = groups
    .map(({ root, children }) => {
      const sections = [root, ...children]
        .map((category) => {
          assignedIds.add(category.id);
          return {
            id: category.id,
            rootId: root.id,
            title: tl(category.name),
            services: servicesByCategory.get(category.id) ?? [],
          };
        })
        .filter((section) => section.services.length > 0);
      return { id: root.id, title: tl(root.name), sections };
    })
    .filter((group) => group.sections.length > 0);

  const uncategorized = services.filter((service) => !assignedIds.has(service.categoryId));
  if (uncategorized.length) {
    const id = '__other_services__';
    const title = t('category.otherServices');
    navigation.push({ id, title, sections: [{ id, rootId: id, title, services: uncategorized }] });
  }
  const sections = navigation.flatMap((group) => group.sections);
  const requestedSection =
    sections.find((section) => section.id === categoryId) ??
    navigation.find((group) => group.id === categoryId)?.sections[0];
  const requestedId = requestedSection?.id;
  const requestedRootId = requestedSection?.rootId;
  const [activeId, setActiveId] = useState('');
  const content = useRef<ComponentRef<typeof ScrollView>>(null);
  const sidebar = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentSize = useRef({ height: 0, viewport: 0 });
  const sidebarSize = useRef({ offset: 0, viewport: 0 });
  const sectionOffsets = useRef(new Map<string, number>());
  const sidebarItems = useRef(new Map<string, { y: number; height: number }>());
  const jumpOffset = useRef<number | null>(null);
  const appliedRequest = useRef<string | undefined>(undefined);

  const jumpToCategory = useCallback((id: string, rootId = id) => {
    const sectionY = id ? sectionOffsets.current.get(id) : 0;
    const { height, viewport } = contentSize.current;
    if (sectionY === undefined || !height || !viewport || !content.current) return false;

    const y = Math.min(sectionY, Math.max(0, height - viewport));
    jumpOffset.current = y;
    setActiveId(rootId);
    content.current.scrollTo({ y, animated: false });
    return true;
  }, []);

  const applyRequestedCategory = useCallback(
    (requestedId?: string, rootId?: string) => {
      if (
        requestedId &&
        requestedId !== appliedRequest.current &&
        jumpToCategory(requestedId, rootId)
      ) {
        appliedRequest.current = requestedId;
      }
    },
    [jumpToCategory],
  );

  useEffect(() => {
    if (!requestedId) {
      appliedRequest.current = undefined;
      return;
    }
    const frame = requestAnimationFrame(() => applyRequestedCategory(requestedId, requestedRootId));
    return () => cancelAnimationFrame(frame);
  }, [applyRequestedCategory, requestedId, requestedRootId]);

  useEffect(() => {
    const item = sidebarItems.current.get(activeId);
    const { offset, viewport } = sidebarSize.current;
    if (!item || !viewport) return;
    if (item.y < offset) sidebar.current?.scrollTo({ y: item.y, animated: false });
    else if (item.y + item.height > offset + viewport) {
      sidebar.current?.scrollTo({ y: item.y + item.height - viewport, animated: false });
    }
  }, [activeId]);

  const followScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = Math.max(0, nativeEvent.contentOffset.y);
    if (jumpOffset.current !== null) {
      if (Math.abs(y - jumpOffset.current) <= 2) return;
      jumpOffset.current = null;
    }
    if (y <= 2) {
      setActiveId('');
      return;
    }
    const { height, viewport } = contentSize.current;
    if (height > viewport && y + viewport >= height - 2) {
      setActiveId(sections.at(-1)?.rootId ?? '');
      return;
    }
    const visible = sections.findLast((section) => {
      const offset = sectionOffsets.current.get(section.id);
      return offset !== undefined && offset <= y + 20;
    });
    setActiveId(visible?.rootId ?? '');
  };

  const refresh = () => {
    void categoriesQuery.refetch();
    void servicesQuery.refetch();
  };

  return (
    <View className="flex-1 bg-white">
      <CategoryHeader city={tl(home?.center?.city, '')} />
      <View className="flex-1 flex-row">
        <ScrollView
          ref={sidebar}
          onLayout={({ nativeEvent }) => {
            sidebarSize.current.viewport = nativeEvent.layout.height;
          }}
          onScroll={({ nativeEvent }) => {
            sidebarSize.current.offset = nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          style={{
            flexGrow: 0,
            width: '26.5%',
            maxWidth: SIDEBAR_MAX_WIDTH,
            backgroundColor: authColors.tint,
          }}
          contentContainerStyle={{ paddingHorizontal: 7, paddingVertical: 12, gap: 4 }}
        >
          {[{ id: '', title: t('tabs.category'), sections: [] }, ...navigation].map(
            ({ id, title, sections: subgroups }) => (
              <View
                key={id ? `category-${id}` : 'overview'}
                onLayout={({ nativeEvent }) => {
                  sidebarItems.current.set(id, nativeEvent.layout);
                }}
              >
                <CategoryNavItem
                  label={title}
                  active={activeId === id}
                  onPress={() => jumpToCategory(subgroups[0]?.id ?? id, id)}
                />
              </View>
            ),
          )}
        </ScrollView>
        <ScrollView
          ref={content}
          scrollEventThrottle={16}
          onScroll={followScroll}
          onScrollBeginDrag={() => {
            jumpOffset.current = null;
          }}
          onLayout={({ nativeEvent }) => {
            contentSize.current.viewport = nativeEvent.layout.height;
            applyRequestedCategory(requestedId, requestedRootId);
          }}
          onContentSizeChange={(_, height) => {
            contentSize.current.height = height;
            applyRequestedCategory(requestedId, requestedRootId);
          }}
          className="min-w-0 flex-1 bg-white"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 14,
            paddingTop: 18,
            paddingBottom: 24,
            gap: 18,
          }}
          refreshControl={
            <RefreshControl
              refreshing={categoriesQuery.isRefetching || servicesQuery.isRefetching}
              onRefresh={refresh}
              tintColor={authColors.teal}
            />
          }
        >
          {categoriesQuery.isLoading || servicesQuery.isLoading ? (
            <View className="flex-row flex-wrap" style={GRID_GAP}>
              {SKELETON_KEYS.map((key) => (
                <View key={key} style={{ width: TILE_WIDTH }}>
                  <LoadingBlock height={94} />
                </View>
              ))}
            </View>
          ) : (categoriesQuery.isError && !categoriesQuery.data) ||
            (servicesQuery.isError && !servicesQuery.data) ? (
            <ErrorState
              message={t('errors.server')}
              onRetry={refresh}
              retryLabel={t('common.retry')}
            />
          ) : sections.length === 0 ? (
            <EmptyState icon="magnify-close" title={t('category.empty')} />
          ) : (
            <>
              {sections.map((section) => (
                <View
                  key={section.id}
                  className="gap-2"
                  onLayout={({ nativeEvent }) => {
                    sectionOffsets.current.set(section.id, nativeEvent.layout.y);
                    applyRequestedCategory(requestedId, requestedRootId);
                  }}
                >
                  <AppText variant="label">{section.title}</AppText>
                  <View className="flex-row flex-wrap" style={GRID_GAP}>
                    {section.services.map((service) => (
                      <ServiceTile
                        key={service.id}
                        service={service}
                        onPress={() => router.push(routes.service(service.id))}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: TILE_WIDTH,
    minHeight: 94,
    borderRadius: 14,
    backgroundColor: TILE_BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  tileContent: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
  },
  iconSlot: {
    width: TILE_ICON_SIZE,
    height: TILE_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: TILE_ICON_SIZE, height: TILE_ICON_SIZE },
  tileLabel: { width: '100%', color: authColors.ink, textAlign: 'center' },
});
