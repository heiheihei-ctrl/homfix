import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { deviceLocale, setAppLanguage } from '@/lib/i18n';
import type { AppLocale } from '@/types';

interface PreferencesState {
  language: AppLocale;
  pushEnabled: boolean;
  locationEnabled: boolean;
  recentSearches: string[];
  hasHydrated: boolean;
  setLanguage: (language: AppLocale) => void;
  setPushEnabled: (enabled: boolean) => void;
  setLocationEnabled: (enabled: boolean) => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  setHasHydrated: (value: boolean) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      language: deviceLocale(),
      pushEnabled: true,
      locationEnabled: false,
      recentSearches: ['pipe repair', 'air-conditioner cleaning', 'bathroom renovation'],
      hasHydrated: false,
      setLanguage: (language) => {
        setAppLanguage(language);
        set({ language });
      },
      setPushEnabled: (pushEnabled) => set({ pushEnabled }),
      setLocationEnabled: (locationEnabled) => set({ locationEnabled }),
      addRecentSearch: (query) =>
        set((state) => ({
          recentSearches: [query, ...state.recentSearches.filter((item) => item !== query)].slice(
            0,
            6,
          ),
        })),
      clearRecentSearches: () => set({ recentSearches: [] }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: 'homfix.preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ language, pushEnabled, locationEnabled, recentSearches }) => ({
        language,
        pushEnabled,
        locationEnabled,
        recentSearches,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          setAppLanguage(state.language);
          state.setHasHydrated(true);
        }
      },
    },
  ),
);
