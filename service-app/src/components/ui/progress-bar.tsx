import { View } from 'react-native';

interface ProgressBarProps {
  value?: number;
  progress?: number;
  tone?: 'brand' | 'sun' | 'sky' | 'danger';
  height?: number;
}

const toneClass = {
  brand: 'bg-brand-500',
  sun: 'bg-sun-500',
  sky: 'bg-sky-500',
  danger: 'bg-danger-500',
} as const;

export function ProgressBar({ value, progress, tone = 'brand', height = 6 }: ProgressBarProps) {
  const amount = value ?? progress ?? 0;
  const clamped = Math.min(100, Math.max(0, Math.round(amount)));
  return (
    <View className="w-full overflow-hidden rounded-full bg-ink-100" style={{ height }}>
      <View
        className={`h-full rounded-full ${toneClass[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </View>
  );
}
