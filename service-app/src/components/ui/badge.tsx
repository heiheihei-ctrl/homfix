import { View } from 'react-native';

import { AppText } from './app-text';

export type BadgeTone = 'brand' | 'sky' | 'sun' | 'danger' | 'muted' | 'grape';

const toneClasses: Record<BadgeTone, { container: string; text: string }> = {
  brand: { container: 'bg-brand-50 border-brand-100', text: 'text-brand-600' },
  sky: { container: 'bg-sky-50 border-sky-100', text: 'text-sky-600' },
  sun: { container: 'bg-sun-50 border-sun-100', text: 'text-sun-600' },
  danger: { container: 'bg-danger-50 border-danger-50', text: 'text-danger-500' },
  muted: { container: 'bg-ink-100 border-ink-100', text: 'text-ink-500' },
  grape: { container: 'bg-grape-50 border-grape-50', text: 'text-grape-500' },
};

interface BadgeProps {
  multiline?: boolean;
  label: string;
  tone?: BadgeTone;
  size?: 'sm' | 'md';
}

export function Badge({ label, tone = 'muted', size = 'sm', multiline = false }: BadgeProps) {
  const style = toneClasses[tone];
  return (
    <View
      className={`max-w-full self-start rounded-full border ${style.container} ${
        size === 'sm' ? 'px-2 py-0.5' : 'px-2.5 py-1'
      }`}
    >
      <AppText
        className={`${style.text} ${size === 'sm' ? 'text-[10px]' : 'text-[11px]'} font-bold`}
        numberOfLines={multiline ? undefined : 1}
      >
        {label}
      </AppText>
    </View>
  );
}
