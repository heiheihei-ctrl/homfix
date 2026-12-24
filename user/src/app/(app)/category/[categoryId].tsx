import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { ServiceCard } from '@/components/service-card';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { applianceRepairGroups, findApplianceRepairService } from '@/constants/appliance-repair';
import { useCategories, useServices } from '@/hooks/queries/catalog';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Category, Service } from '@/types';

function getCategoryTabs(
  root: Category,
  categories: Category[],
  services: Service[],
  linked?: Service,
) {
  const children = categories.filter((item) => item.parentId === root.id && item.id !== root.id);
  const rootServices = services.filter((item) => item.categoryId === root.id);
  if (root.id === 'repair' && !children.length) {
    const groups = applianceRepairGroups.map((group) => ({
      id: group.id,
      name: group.name,
      rows: group.options.flatMap((name) => {
        const service = findApplianceRepairService(rootServices, name);
        return service ? [{ key: name.zh, name, service }] : [];
      }),
    })).filter((group) => group.rows.length > 0);
    if (
      groups.length > 0 &&
      (!linked || groups.some((group) => group.rows.some((row) => row.service.id === linked.id)))
    ) {
      return groups;
    }
  }

  const tabs = rootServices.length || !children.length ? [root, ...children] : children;
  return tabs.map((category) => ({
    id: category.id,
    name: category.name,
    rows: services
      .filter((item) => item.categoryId === category.id)
      .map((service) => ({
        key: service.id,
        name: service.name,
        service,
      })),
  }));
}

export default function CategoryDetailScreen() {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { categoryId, serviceId } = useLocalSearchParams<{
    categoryId: string;
    serviceId?: string;
  }>();
  const categoriesQuery = useCategories();
  const servicesQuery = useServices();
  const categories = categoriesQuery.data ?? [];
  const services = servicesQuery.data?.items ?? [];
  const category = categories.find((item) => item.id === categoryId);
  const root = categories.find((item) => item.id === category?.parentId) ?? category;
  const linked = services.find((item) => item.id === serviceId);
  const tabs = root ? getCategoryTabs(root, categories, services, linked) : [];
  const routeKey = `${categoryId}:${serviceId ?? ''}`;
  const [selection, setSelection] = useState<{ routeKey: string; tabId: string }>();
  const defaultTab =
    tabs.find((tab) => tab.rows.some((row) => row.service?.id === serviceId && row.service)) ??
    tabs.find((tab) => tab.id === categoryId && categoryId !== root?.id) ??
    tabs.find((tab) => tab.rows.length) ??
    tabs[0];
  const activeTab =
    (selection?.routeKey === routeKey
      ? tabs.find((tab) => tab.id === selection.tabId)
      : undefined) ?? defaultTab;

  const refresh = () => {
    void categoriesQuery.refetch();
    void servicesQuery.refetch();
  };

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={root ? tl(root.name) : t('service.detailTitle')} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 24, gap: 18 }}
        refreshControl={
          <RefreshControl
            refreshing={categoriesQuery.isRefetching || servicesQuery.isRefetching}
            onRefresh={refresh}
            tintColor={authColors.teal}
          />
        }
      >
        {categoriesQuery.isLoading || servicesQuery.isLoading ? (
          <LoadingBlock height={84} />
        ) : (categoriesQuery.isError && !categoriesQuery.data) ||
          (servicesQuery.isError && !servicesQuery.data) ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={refresh}
            retryLabel={t('common.retry')}
          />
        ) : !root ? (
          <EmptyState
            icon="magnify-close"
            title={t('category.empty')}
            actionLabel={t('home.shortcuts.all')}
            onAction={() => router.push(routes.category())}
          />
        ) : (
          <>
            {tabs.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, flexGrow: 1 }}
              >
                {tabs.map((tab) => {
                  const active = tab.id === activeTab?.id;
                  return (
                    <Pressable
                      key={tab.id}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => setSelection({ routeKey, tabId: tab.id })}
                      className="min-h-[40px] flex-1 items-center justify-center rounded-full border px-4"
                      style={{
                        backgroundColor: active ? authColors.teal : authColors.white,
                        borderColor: active ? authColors.teal : authColors.tint,
                      }}
                    >
                      <AppText
                        variant="label"
                        style={{ color: active ? authColors.white : authColors.ink }}
                      >
                        {tl(tab.name)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            <View className="gap-3">
              {activeTab?.rows.length ? (
                activeTab.rows.map(({ key, name, service }) => (
                  <ServiceCard
                    key={key}
                    variant="catalog"
                    service={service}
                    displayName={tl(name)}
                    onPress={() => router.push(routes.service(service.id))}
                  />
                ))
              ) : (
                <EmptyState icon="magnify-close" title={t('product.noServices')} />
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
