import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Category } from '@/types';

interface CategorySidebarProps {
  categories: Category[];
  activeId?: string;
  onSelect: (id: string) => void;
}

export function CategorySidebar({ categories, activeId, onSelect }: CategorySidebarProps) {
  const { tl } = useLocalized();

  return (
    <View className="w-[72px] shrink-0 self-stretch">
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 2, paddingRight: 4, paddingBottom: 96 }}
      >
        {categories.map((category) => {
          const active = category.id === activeId;
          return (
            <Pressable
              key={category.id}
              onPress={() => onSelect(category.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className="flex-row items-center py-3"
            >
              <View
                className={`mr-1 h-4 w-[3px] rounded-full ${
                  active ? 'bg-brand-500' : 'bg-transparent'
                }`}
              />
              <AppText
                className={`text-[11px] ${active ? 'font-bold text-brand-700' : 'text-ink-400'}`}
                numberOfLines={1}
              >
                {tl(category.name)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
