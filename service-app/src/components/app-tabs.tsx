import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { proColors } from '@/components/ui/pro-surface';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

const destinations = [
  { name: 'index', title: 'tabs.workbench', icon: 'home-outline', href: routes.workbench },
  { name: 'manager-orders', title: 'tabs.managerOrders', icon: 'account-supervisor-outline', href: routes.managerOrders },
  { name: 'tasks', title: 'tabs.tasks', icon: 'file-document-outline', href: routes.tasks() },
  { name: 'learn', title: 'tabs.learn', icon: 'shield-check-outline', href: routes.learn() },
  { name: 'mine', title: 'tabs.mine', icon: 'account-outline', href: routes.mine },
] as const;

type Destination = (typeof destinations)[number];

export default function AppTabs() {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const hideLearning = usePreferencesStore((state) => state.activeRole !== 'tech');
  const isManager = useAuthStore((state) => state.worker?.roles.includes('manager') ?? false);

  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarShowLabel: false,
      tabBarStyle: { height: 70 + bottom, paddingBottom: bottom, backgroundColor: '#FFFFFF', borderTopWidth: 0 },
      tabBarIconStyle: { width: 64, height: 58 },
    }}>
      {destinations.map((item) => (
        <Tabs.Screen key={item.name} name={item.name} options={{
          title: t(item.title),
          href: (hideLearning && item.name === 'learn') || (!isManager && item.name === 'manager-orders') ? null : undefined,
          tabBarIcon: ({ focused }) => <TabFace icon={item.icon} title={t(item.title)} focused={focused} />,
        }} />
      ))}
    </Tabs>
  );
}

export function JobBoardTabs() {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const hideLearning = usePreferencesStore((state) => state.activeRole !== 'tech');
  const isManager = useAuthStore((state) => state.worker?.roles.includes('manager') ?? false);
  return (
    <View className="flex-row bg-white" style={{ paddingBottom: bottom }}>
      {destinations.filter((item) => (!hideLearning || item.name !== 'learn') &&
        (isManager || item.name !== 'manager-orders')).map((item) => (
        <Pressable key={item.name} accessibilityRole="tab" accessibilityState={{ selected: item.name === 'tasks' }}
          className="h-[70px] flex-1 items-center justify-center" onPress={() => router.navigate(item.href)}>
          <TabFace icon={item.icon} title={t(item.title)} focused={item.name === 'tasks'} />
        </Pressable>
      ))}
    </View>
  );
}

function TabFace({ icon, title, focused }: { icon: Destination['icon']; title: string; focused: boolean }) {
  const color = focused ? proColors.brand : proColors.muted;
  return <View className="h-[58px] w-[64px] items-center justify-center gap-1 rounded-[21px]"
    style={{ backgroundColor: focused ? proColors.tint : 'transparent' }}>
    <MaterialCommunityIcons name={icon} size={21} color={color} />
    <AppText variant="caption" numberOfLines={1} style={{ color }}>{title}</AppText>
  </View>;
}
