import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';
import { ProHeader } from './pro-surface';

interface AppBarProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  right?: ReactNode;
  transparent?: boolean;
}

export function AppBar({
  title,
  subtitle,
  showBack = true,
  right,
  transparent = false,
}: AppBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  if (title && !subtitle && !transparent) {
    return <ProHeader title={title} accessory={right} back={showBack ? () => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } : undefined} />;
  }

  return (
    <View
      className={`flex-row items-center gap-3 px-4 pb-3 ${
        transparent ? '' : 'border-b border-ink-100 bg-steel-50'
      }`}
      style={{ paddingTop: insets.top + 8 }}
    >
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          className="h-10 w-10 items-center justify-center rounded-full bg-white"
        >
          <AppIcon name="chevron-left" size={24} color={colors.ink} />
        </Pressable>
      ) : null}

      <View className="flex-1">
        {title ? (
          <AppText variant="heading" numberOfLines={1}>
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
  tone?: 'light' | 'plain';
}

export function IconButton({ icon, onPress, label, tone = 'light' }: IconButtonProps) {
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
    </Pressable>
  );
}
