import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { colors } from '@/constants/theme';
import i18n, { SUPPORTED_LOCALES, localeLabel } from '@/lib/i18n';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';
import type { AppLocale } from '@/types';

interface LanguageSheetProps {
  visible: boolean;
  onDismiss: () => void;
}

/**
 * Language picker.
 *
 * Each option is labelled in its own script — a Malay speaker looking for their
 * language should not have to read English to find it. Selecting one applies the
 * bundle immediately and persists the choice, so the next cold start skips the
 * device-language guess.
 */
export function LanguageSheet({ visible, onDismiss }: LanguageSheetProps) {
  const { t, i18n: instance } = useTranslation();
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const active = instance.language as AppLocale;

  const pick = async (code: AppLocale) => {
    await i18n.changeLanguage(code);
    setLanguage(code);
    onDismiss();
    toast(i18n.t('language.changed', { language: localeLabel(code) }));
  };

  return (
    <BottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title={t('language.title')}
      subtitle={t('language.subtitle')}
    >
      <View className="gap-2 pb-2">
        {SUPPORTED_LOCALES.map((option) => {
          const selected = option.code === active;
          return (
            <Pressable
              key={option.code}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.nativeLabel}
              onPress={() => void pick(option.code)}
              className={`min-h-[56px] flex-row items-center gap-3 rounded-2xl border px-4 py-3 active:opacity-90 ${
                selected ? 'border-brand-300 bg-brand-50' : 'border-ink-100 bg-white'
              }`}
            >
              <View
                className={`h-9 w-9 items-center justify-center rounded-xl ${
                  selected ? 'bg-brand-500' : 'bg-ink-100'
                }`}
              >
                <AppText
                  className={`text-[13px] font-bold ${selected ? 'text-white' : 'text-ink-500'}`}
                >
                  {option.shortLabel}
                </AppText>
              </View>
              <AppText variant="subtitle" className="flex-1">
                {option.nativeLabel}
              </AppText>
              {selected ? <AppIcon name="check-circle" size={22} color={colors.brand} /> : null}
            </Pressable>
          );
        })}
      </View>
      <AppText variant="caption" tone="muted" className="pb-1">
        {t('language.autoHint')}
      </AppText>
    </BottomSheet>
  );
}
