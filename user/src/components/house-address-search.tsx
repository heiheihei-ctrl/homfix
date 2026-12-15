import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddressMapLookup } from '@/components/address-map-lookup';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { userApi } from '@/lib/api/user';
import type { HouseAddressSuggestion } from '@/types';

interface AddressMatchesProps {
  city: string;
  keywords: string;
  onSelect: (suggestion: HouseAddressSuggestion) => void;
}

export function AddressMatches({ city, keywords, onSelect }: AddressMatchesProps) {
  const { t } = useTranslation();
  const term = keywords.trim();
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term), 300);
    return () => clearTimeout(timer);
  }, [term]);

  const ready = Boolean(city) && term.length >= 2 && term === debounced;
  const client = useQueryClient();
  const queryKey = ['house-address-suggestions', city, debounced];
  const matches = useQuery({
    queryKey,
    queryFn: ({ signal }) => userApi.houseAddressSuggestions(city, debounced, signal),
    enabled: ready,
    staleTime: 60_000,
    retry: false,
  });
  if (!ready) return null;
  const error = matches.error;
  const useMap = Platform.OS !== 'web' && isAxiosError(error) &&
    (!error.response || error.response.status >= 500);

  return (
    <View
      className="overflow-hidden rounded-xl border bg-white"
      style={{ borderColor: authColors.line }}
    >
      {matches.data?.length ? (
        matches.data.map((suggestion, index) => (
          <Pressable
            key={`${suggestion.name}-${suggestion.latitude}-${suggestion.longitude}-${index}`}
            accessibilityRole="button"
            onPress={() => onSelect(suggestion)}
            className="flex-row items-center gap-3 border-b px-3 py-3"
            style={{ borderColor: authColors.tint }}
          >
            <AppIcon name="map-marker-outline" color={authColors.teal} size={20} />
            <View className="flex-1 gap-1">
              <AppText weight="bold">{suggestion.name}</AppText>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {[suggestion.district, suggestion.address].filter(Boolean).join(' ')}
              </AppText>
            </View>
          </Pressable>
        ))
      ) : useMap ? (
        <AddressMapLookup
          key={JSON.stringify(queryKey)}
          city={city}
          keywords={debounced}
          onResults={(items) => client.setQueryData(queryKey, items)}
        />
      ) : (
        <AppText variant="caption" className="p-3" style={{ color: authColors.muted }}>
          {t(
            matches.isPending
              ? 'houses.searching'
              : matches.isError
                ? 'houses.searchError'
                : 'houses.noAddressMatches',
          )}
        </AppText>
      )}
    </View>
  );
}

export function HouseAddressSearch({
  city,
  keywords,
  onClose,
  onSelect,
}: AddressMatchesProps & { onClose: () => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(keywords);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={t('houses.searchAddress')} onBack={onClose} />
        <KeyboardScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 12 }}
        >
          <TextInput
            accessibilityLabel={t('houses.searchAddress')}
            placeholder={t('houses.searchPlaceholder')}
            value={search}
            onChangeText={setSearch}
            autoFocus
            mode="outlined"
            maxLength={80}
            outlineColor={authColors.line}
            activeOutlineColor={authColors.teal}
            outlineStyle={{ borderRadius: 12 }}
            left={<TextInput.Icon icon="magnify" />}
          />
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {city} · {t('houses.searchHint')}
          </AppText>
          <AddressMatches city={city} keywords={search} onSelect={onSelect} />
        </KeyboardScrollView>
      </SafeAreaView>
    </Modal>
  );
}
