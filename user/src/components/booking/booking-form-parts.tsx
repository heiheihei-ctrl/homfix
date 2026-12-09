import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { AppText } from '@/components/ui/app-text';
import { formatDate, formatDayNumber, formatWeekday } from '@/lib/format';

export function FormSection({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <View className="rounded-3xl border border-ink-100 bg-white p-4">
      <View className="mb-3 flex-row items-center justify-between">
        <AppText variant="subtitle">{title}</AppText>
        {action}
      </View>
      {children}
    </View>
  );
}

export function OptionChip({
  label,
  sublabel,
  active,
  disabled = false,
  onPress,
}: {
  label: string;
  sublabel?: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected: active, disabled }}
      className={`flex-1 items-center rounded-2xl border px-2 py-3 ${
        disabled
          ? 'border-ink-100 bg-ink-100/60'
          : active
            ? 'border-brand-500 bg-brand-50'
            : 'border-ink-100 bg-white'
      }`}
    >
      <AppText
        className={`text-[13px] font-semibold ${
          disabled ? 'text-ink-300' : active ? 'text-brand-700' : 'text-ink-900'
        }`}
      >
        {label}
      </AppText>
      {sublabel ? (
        <AppText
          className={`mt-0.5 text-[10px] ${
            disabled ? 'text-ink-300' : active ? 'text-brand-600' : 'text-ink-400'
          }`}
        >
          {sublabel}
        </AppText>
      ) : null}
    </Pressable>
  );
}

export function DateStrip({
  dates,
  selectedIndex,
  onSelect,
  disabledIndices = [],
}: {
  dates: Date[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  disabledIndices?: number[];
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
    >
      {dates.map((date, index) => {
        const active = index === selectedIndex;
        const disabled = disabledIndices.includes(index);
        return (
          <Pressable
            key={date.toISOString()}
            onPress={() => onSelect(index)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, disabled }}
            accessibilityLabel={formatDate(date)}
            className={`w-14 items-center rounded-2xl border py-2.5 ${
              disabled ? 'border-ink-100 bg-ink-100/60' : 'bg-white'
            }`}
            style={
              active && !disabled
                ? {
                    backgroundColor: authColors.teal,
                    borderColor: authColors.teal,
                  }
                : { borderColor: authColors.line }
            }
          >
            <AppText
              className={`text-[10px] font-semibold uppercase ${
                disabled ? 'text-ink-300' : active ? 'text-white/80' : 'text-ink-400'
              }`}
            >
              {formatWeekday(date)}
            </AppText>
            <AppText
              className={`mt-0.5 text-[17px] font-bold ${
                disabled ? 'text-ink-300' : active ? 'text-white' : 'text-ink-900'
              }`}
            >
              {formatDayNumber(date)}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SummaryRow({
  label,
  value,
  strong = false,
  tone = 'default',
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: 'default' | 'brand' | 'danger';
}) {
  const toneClass =
    tone === 'brand' ? 'text-brand-600' : tone === 'danger' ? 'text-danger-500' : 'text-ink-900';

  return (
    <View className="flex-row items-center justify-between py-1.5">
      <AppText
        className={`${strong ? 'text-[14px] font-bold text-ink-900' : 'text-[13px] text-ink-500'}`}
      >
        {label}
      </AppText>
      <AppText
        className={`${strong ? 'text-[17px] font-bold' : 'text-[13px] font-semibold'} ${toneClass}`}
      >
        {value}
      </AppText>
    </View>
  );
}
