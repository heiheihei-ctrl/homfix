import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from './app-text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Scrolls horizontally instead of wrapping: safer once Malay labels get long. */
  scrollable?: boolean;
}

/**
 * Pill filter. Each pill is at least 44pt tall including hitSlop, and the labels
 * size to their content — never a fixed width — so `Menunggu pelanggan` fits
 * without truncating.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  scrollable = true,
}: SegmentedProps<T>) {
  const pills = options.map((option) => {
    const selected = option.value === value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={option.label}
        onPress={() => onChange(option.value)}
        hitSlop={6}
        className={`min-h-[40px] flex-row items-center justify-center gap-1.5 rounded-full border px-4 py-2 active:opacity-80 ${
          selected ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white'
        }`}
      >
        <AppText
          variant="label"
          className={selected ? 'text-brand-700' : 'text-ink-700'}
          numberOfLines={1}
        >
          {option.label}
        </AppText>
        {typeof option.count === 'number' ? (
          <AppText
            className={`text-[11px] font-bold ${selected ? 'text-brand-700' : 'text-ink-400'}`}
          >
            {option.count}
          </AppText>
        ) : null}
      </Pressable>
    );
  });

  if (!scrollable) {
    return <View className="flex-row flex-wrap gap-2">{pills}</View>;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 px-5"
      className="-mx-5"
      keyboardShouldPersistTaps="handled"
    >
      {pills}
    </ScrollView>
  );
}
