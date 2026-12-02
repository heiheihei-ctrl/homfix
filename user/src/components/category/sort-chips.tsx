import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';

export type ServiceSort = 'recommended' | 'price' | 'rating';

const SORT_OPTIONS: { value: ServiceSort; labelKey: string }[] = [
  { value: 'recommended', labelKey: 'category.sortRecommended' },
  { value: 'price', labelKey: 'category.sortPrice' },
  { value: 'rating', labelKey: 'category.sortRating' },
];

interface SortChipsProps {
  value: ServiceSort;
  onChange: (value: ServiceSort) => void;
}

export function SortChips({ value, onChange }: SortChipsProps) {
  const { t } = useTranslation();

  return (
    <View className="mt-4 flex-row items-center gap-2 pl-4">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="flex-1"
        contentContainerStyle={{ gap: 8, paddingRight: 4 }}
      >
        {SORT_OPTIONS.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={`rounded-full px-3.5 py-2 ${active ? 'bg-brand-600' : 'bg-white'}`}
            >
              <AppText
                className={`text-[12px] font-semibold ${active ? 'text-white' : 'text-ink-500'}`}
              >
                {t(option.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable
        onPress={() => onChange('recommended')}
        accessibilityRole="button"
        accessibilityLabel={t('category.filters')}
        className="mr-4 h-10 w-10 items-center justify-center rounded-2xl bg-white"
      >
        <AppIcon name="tune-variant" size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}
