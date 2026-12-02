import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

type TabIcon = keyof typeof MaterialCommunityIcons.glyphMap;

const TAB_ICONS: Record<string, { active: TabIcon; inactive: TabIcon }> = {
  index: { active: 'home-variant', inactive: 'home-variant-outline' },
  category: { active: 'view-grid', inactive: 'view-grid-outline' },
  orders: { active: 'clipboard-text', inactive: 'clipboard-text-outline' },
  profile: { active: 'account-circle', inactive: 'account-circle-outline' },
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 12);

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarLabelStyle: { fontSize: 11, lineHeight: 16, fontWeight: '600', marginTop: 2 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          height: 70 + bottomPadding,
          paddingTop: 7,
          paddingBottom: bottomPadding,
        },
        tabBarIcon: ({ color, focused, size }) => {
          const icons = TAB_ICONS[route.name] ?? TAB_ICONS.index;
          return (
            <MaterialCommunityIcons
              name={focused ? icons.active : icons.inactive}
              size={size - 1}
              color={color as string}
            />
          );
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="category" options={{ title: t('tabs.category') }} />
      <Tabs.Screen name="orders" options={{ title: t('tabs.orders') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
