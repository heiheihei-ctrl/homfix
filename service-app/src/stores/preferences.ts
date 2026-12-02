import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { deviceLocale, setAppLanguage } from '@/lib/i18n';
import type { AppLocale, WorkerRole } from '@/types';

interface PreferencesState {
  language: AppLocale;
  activeRole: WorkerRole;
  pushEnabled: boolean;
  setLanguage: (language: AppLocale) => void;
  setActiveRole: (role: WorkerRole) => void;
  setPushEnabled: (enabled: boolean) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      language: deviceLocale(),
      activeRole: 'tech',
      pushEnabled: true,
      setLanguage: (language) => {
        setAppLanguage(language);
        set({ language });
      },
      setActiveRole: (activeRole) => set({ activeRole }),
      setPushEnabled: (pushEnabled) => set({ pushEnabled }),
    }),
    {
      name: 'homfixpro.preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ language, activeRole, pushEnabled }) => ({
        language,
        activeRole,
        pushEnabled,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) setAppLanguage(state.language);
      },
    },
  ),
);
