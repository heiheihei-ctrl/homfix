import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  right?: ReactNode;
  className?: string;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  right,
  className = '',
}: SectionHeaderProps) {
  return (
    <View className={`flex-row items-end justify-between gap-3 ${className}`}>
      <View className="flex-1">
        <AppText variant="heading">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" className="mt-1">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={8}
          className="flex-row items-center gap-0.5 pb-0.5"
        >
          <AppText variant="label" tone="brand">
            {actionLabel}
          </AppText>
          <AppIcon name="chevron-right" size={16} color={colors.brand} />
        </Pressable>
      ) : null}
    </View>
  );
}
