import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { usePreferencesStore } from '@/stores/preferences';

export default function AppTabs() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);
  // Training only applies to technicians, so designers get no learning tab.
  const role = usePreferencesStore((state) => state.activeRole);
  const isDesigner = role === 'designer';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: {
          height: 60 + bottomPadding,
          paddingTop: 5,
          paddingBottom: bottomPadding,
          borderTopColor: colors.line,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.workbench'),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="view-dashboard-outline"
              color={String(color)}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: t('tabs.tasks'),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="clipboard-text-outline"
              color={String(color)}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: t('tabs.learn'),
          href: isDesigner ? null : undefined,
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="school-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="mine"
        options={{
          title: t('tabs.mine'),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-outline" color={String(color)} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
