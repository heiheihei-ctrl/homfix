import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

type RowTone = 'brand' | 'sky' | 'sun' | 'danger' | 'neutral';

const iconSurface: Record<RowTone, string> = {
  brand: 'bg-brand-50',
  sky: 'bg-sky-50',
  sun: 'bg-sun-50',
  danger: 'bg-danger-50',
  neutral: 'bg-ink-100',
};

const iconColor: Record<RowTone, string> = {
  brand: colors.brand,
  sky: colors.sky,
  sun: colors.sun,
  danger: colors.danger,
  neutral: colors.inkSecondary,
};

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: string;
  tone?: RowTone;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  /** Last row in a group drops the divider. */
  last?: boolean;
}

export function ListRow({
  title,
  subtitle,
  icon,
  tone = 'neutral',
  value,
  right,
  onPress,
  showChevron = true,
  last = false,
}: ListRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      onPress={onPress}
      disabled={!onPress}
      className={`min-h-[56px] flex-row items-center gap-3 px-4 py-3 ${
        onPress ? 'active:bg-steel-50' : ''
      } ${last ? '' : 'border-b border-ink-100'}`}
    >
      {icon ? (
        <View className={`h-9 w-9 items-center justify-center rounded-xl ${iconSurface[tone]}`}>
          <AppIcon name={icon} size={18} color={iconColor[tone]} />
        </View>
      ) : null}

      <View className="flex-1">
        <AppText variant="subtitle" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" className="mt-0.5" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {value ? (
        <AppText variant="label" tone="muted" numberOfLines={1} className="max-w-[45%]">
          {value}
        </AppText>
      ) : null}
      {right}
      {onPress && showChevron ? (
        <AppIcon name="chevron-right" size={20} color={colors.inkMuted} />
      ) : null}
    </Pressable>
  );
}

/** Groups rows inside one white card, matching the iOS inset-grouped look. */
export function ListGroup({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-2xl border border-ink-100 bg-white">{children}</View>
  );
}
