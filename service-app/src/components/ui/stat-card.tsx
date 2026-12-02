import { View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface StatCardProps {
  label: string;
  value: string;
  tone?: 'brand' | 'sun' | 'danger' | 'default';
  icon?: string;
}

const valueTone = {
  brand: 'text-brand-600',
  sun: 'text-sun-600',
  danger: 'text-danger-500',
  default: 'text-ink-900',
} as const;

const iconTone = {
  brand: colors.brand,
  sun: colors.sun,
  danger: colors.danger,
  default: colors.inkMuted,
} as const;

export function StatCard({ label, value, tone = 'default', icon }: StatCardProps) {
  return (
    <View className="flex-1 items-center rounded-2xl border border-ink-100 bg-white px-2 py-3">
      {icon ? <AppIcon name={icon} size={15} color={iconTone[tone]} /> : null}
      <AppText
        className={`${icon ? 'mt-1' : ''} text-[17px] font-bold ${valueTone[tone]}`}
        numberOfLines={1}
      >
        {value}
      </AppText>
      <AppText className="mt-0.5 text-center text-[10px] leading-3 text-ink-500" numberOfLines={2}>
        {label}
      </AppText>
    </View>
  );
}
