import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ServiceCard } from '@/components/service-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useServices } from '@/hooks/queries/catalog';
import { routes } from '@/lib/routes';
import { usePreferencesStore } from '@/stores/preferences';

export default function SearchScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const recent = usePreferencesStore((state) => state.recentSearches);
  const addRecent = usePreferencesStore((state) => state.addRecentSearch);
  const clearRecent = usePreferencesStore((state) => state.clearRecentSearches);

  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const servicesQuery = useServices(trimmed ? { q: trimmed } : undefined);
  const results = trimmed ? (servicesQuery.data?.items ?? []) : [];

  return (
    <View className="flex-1 bg-sand-100" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center gap-2 px-4 pb-3">
        <View className="flex-1 flex-row items-center gap-2 rounded-full border border-ink-100 bg-white px-3.5">
          <AppIcon name="magnify" size={18} color={colors.inkMuted} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => trimmed && addRecent(trimmed)}
            placeholder={t('search.placeholder')}
            placeholderTextColor={colors.inkMuted}
            returnKeyType="search"
            className="h-11 flex-1 text-[14px] text-ink-900"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <AppIcon name="close-circle" size={16} color={colors.inkMuted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <AppText className="text-[14px] font-semibold text-brand-600">
            {t('common.cancel')}
          </AppText>
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
      >
        {!trimmed ? (
          <View>
            <View className="mb-2 flex-row items-center justify-between">
              <AppText variant="label">{t('search.recent')}</AppText>
              {recent.length ? (
                <Pressable onPress={clearRecent} hitSlop={8}>
                  <AppText className="text-[12px] text-ink-400">{t('search.clear')}</AppText>
                </Pressable>
              ) : null}
            </View>
            <View className="flex-row flex-wrap gap-2">
              {recent.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setQuery(item)}
                  className="rounded-full border border-ink-100 bg-white px-3 py-1.5"
                >
                  <AppText className="text-[12px] text-ink-700">{item}</AppText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : servicesQuery.isLoading ? (
          <View className="gap-2">
            <LoadingBlock height={70} />
            <LoadingBlock height={70} />
          </View>
        ) : results.length === 0 ? (
          <EmptyState
            icon="magnify-close"
            title={t('search.empty')}
            description={t('search.emptyHint')}
          />
        ) : (
          <View className="gap-2">
            <AppText variant="micro" className="mb-1">
              {`${t('search.results')} · ${results.length}`}
            </AppText>
            {results.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                variant="row"
                onPress={() => {
                  addRecent(trimmed);
                  router.push(routes.service(service.id));
                }}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
