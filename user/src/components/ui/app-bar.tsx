import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface AppBarProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  right?: ReactNode;
  transparent?: boolean;
  large?: boolean;
}

export function AppBar({
  title,
  subtitle,
  showBack = true,
  right,
  transparent = false,
  large = false,
}: AppBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View
      className={`flex-row items-center gap-3 px-4 pb-4 ${transparent ? '' : 'border-b border-ink-100 bg-sand-100'}`}
      style={{ paddingTop: insets.top + 8 }}
    >
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          className="h-10 w-10 items-center justify-center rounded-full bg-white"
          style={{
            shadowColor: '#17251C',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.06,
            shadowRadius: 6,
            elevation: 1,
          }}
        >
          <AppIcon name="chevron-left" size={24} color={colors.ink} />
        </Pressable>
      ) : null}

      <View className="flex-1">
        {title ? (
          <AppText variant={large ? 'title' : 'heading'} numberOfLines={1}>
            {title}
          </AppText>
        ) : null}
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1} className="mt-0.5">
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {right}
    </View>
  );
}

interface IconButtonProps {
  icon: string;
  onPress?: () => void;
  label: string;
  badge?: number;
  tone?: 'light' | 'plain';
}

export function IconButton({ icon, onPress, label, badge, tone = 'light' }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      className={`h-10 w-10 items-center justify-center rounded-full ${
        tone === 'light' ? 'bg-white' : ''
      }`}
    >
      <AppIcon name={icon} size={22} color={colors.ink} />
      {badge && badge > 0 ? (
        <View className="absolute right-1 top-1 h-4 min-w-[16px] items-center justify-center rounded-full bg-danger-500 px-1">
          <AppText className="text-[9px] font-bold text-white">{badge > 9 ? '9+' : badge}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
