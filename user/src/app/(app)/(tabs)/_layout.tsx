import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';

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
  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: authColors.teal,
        tabBarInactiveTintColor: authColors.ink,
        tabBarActiveBackgroundColor: authColors.icon,
        tabBarItemStyle: { marginHorizontal: 5, borderRadius: 16, overflow: 'hidden' },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: authColors.white,
          borderTopColor: authColors.tint,
          height: 56 + bottomPadding,
          paddingTop: 5,
          paddingHorizontal: 8,
          paddingBottom: bottomPadding,
        },
        tabBarIcon: ({ color, focused }) => {
          const icons = TAB_ICONS[route.name] ?? TAB_ICONS.index;
          return (
            <MaterialCommunityIcons
              name={focused ? icons.active : icons.inactive}
              size={20}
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
