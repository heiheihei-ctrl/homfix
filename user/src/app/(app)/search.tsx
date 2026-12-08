import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { ServiceCard } from '@/components/service-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { useServices } from '@/hooks/queries/catalog';
import { routes } from '@/lib/routes';
import { usePreferencesStore } from '@/stores/preferences';

const diagnosisModes = ['photo', 'voice'] as const;

export default function SearchScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const recent = usePreferencesStore((state) => state.recentSearches);
  const addRecent = usePreferencesStore((state) => state.addRecentSearch);
  const clearRecent = usePreferencesStore((state) => state.clearRecentSearches);
  const [query, setQuery] = useState('');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const trimmed = query.trim();
  const servicesQuery = useServices(trimmed ? { q: trimmed } : undefined);
  const services = servicesQuery.data?.items ?? [];
  const popular = services.filter((service) => service.popular);
  const results = trimmed ? services : (popular.length ? popular : services).slice(0, 6);

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('search.title')} />
      <View
        className="mx-4 my-4 min-h-[46px] flex-row items-center gap-2 rounded-full px-3"
        style={{ backgroundColor: authColors.tint }}
      >
        <AppIcon name="magnify" size={19} color={authColors.teal} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => trimmed && addRecent(trimmed)}
          placeholder={t('catalog.searchPlaceholder')}
          placeholderTextColor={authColors.muted}
          returnKeyType="search"
          className="min-h-[44px] flex-1 p-0 text-sm"
          style={{ color: authColors.ink }}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.clear')}
            onPress={() => setQuery('')}
            hitSlop={6}
          >
            <AppIcon name="close-circle" size={18} color={authColors.muted} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            Keyboard.dismiss();
            setAssistantOpen(true);
          }}
          className="flex-row items-center gap-1 rounded-full px-3 py-2"
          style={{ backgroundColor: authColors.icon }}
        >
          <AppIcon name="message-processing-outline" size={16} color={authColors.teal} />
          <AppText className="text-xs font-semibold" style={{ color: authColors.teal }}>
            {t('home.aiAssistant')}
          </AppText>
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 16 }}
      >
        {!trimmed && recent.length ? (
          <View className="gap-3">
            <AppText variant="label">{t('search.recent')}</AppText>
            <View className="flex-row flex-wrap items-center gap-2">
              {recent.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setQuery(item)}
                  className="rounded-full border bg-white px-3 py-2"
                  style={{ borderColor: authColors.icon }}
                >
                  <AppText className="text-xs" style={{ color: authColors.ink }}>
                    {item}
                  </AppText>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={clearRecent} className="px-3 py-2">
                <AppText className="text-xs font-semibold" style={{ color: authColors.teal }}>
                  {t('search.clear')}
                </AppText>
              </Pressable>
            </View>
          </View>
        ) : null}

        <AppText variant="label">{t(trimmed ? 'search.results' : 'home.commonServices')}</AppText>
        {servicesQuery.isLoading ? (
          <View className="gap-2">
            <LoadingBlock height={86} />
            <LoadingBlock height={86} />
          </View>
        ) : servicesQuery.isError && !servicesQuery.data ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void servicesQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon="magnify-close"
            title={t('search.empty')}
            description={t('search.emptyHint')}
          />
        ) : (
          <View className="gap-2">
            {results.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                variant="catalog"
                onPress={() => {
                  if (trimmed) addRecent(trimmed);
                  router.push(routes.service(service.id));
                }}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <BottomSheet
        visible={assistantOpen}
        onDismiss={() => setAssistantOpen(false)}
        title={t('diagnosis.title')}
      >
        <View className="gap-2 pb-2">
          {diagnosisModes.map((mode) => (
            <Pressable
              key={mode}
              accessibilityRole="button"
              onPress={() => {
                setAssistantOpen(false);
                router.push(routes.diagnosis(mode));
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
