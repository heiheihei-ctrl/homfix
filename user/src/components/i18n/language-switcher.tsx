import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { colors } from '@/constants/theme';
import { SUPPORTED_LOCALES } from '@/lib/i18n';
import { usePreferencesStore } from '@/stores/preferences';

type LanguageSwitcherTone = 'onBrand' | 'surface';

interface LanguageSwitcherProps {
  /** `onBrand` sits on the green login header, `surface` on light backgrounds. */
  tone?: LanguageSwitcherTone;
}

export function LanguageSwitcher({ tone = 'surface' }: LanguageSwitcherProps) {
  const { t } = useTranslation();
  const language = usePreferencesStore((state) => state.language);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const [visible, setVisible] = useState(false);

  const onBrand = tone === 'onBrand';
  const current = SUPPORTED_LOCALES.find((item) => item.code === language) ?? SUPPORTED_LOCALES[0];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('settings.language')}
        hitSlop={8}
        onPress={() => setVisible(true)}
        className="flex-row items-center gap-1.5 rounded-full border px-3 py-2"
        style={
          onBrand
            ? {
                backgroundColor: 'rgba(255, 255, 255, 0.22)',
                borderColor: 'rgba(255, 255, 255, 0.6)',
              }
            : { backgroundColor: colors.surface, borderColor: colors.line }
        }
      >
        <AppIcon name="web" size={15} color={onBrand ? colors.white : colors.brand} />
        <AppText
          className="text-[12px] font-bold"
          style={{ color: onBrand ? colors.white : colors.ink }}
        >
          {current.shortLabel}
        </AppText>
        <AppIcon name="chevron-down" size={14} color={onBrand ? '#D8F3E3' : colors.inkMuted} />
      </Pressable>

      <BottomSheet
        visible={visible}
        onDismiss={() => setVisible(false)}
        title={t('settings.language')}
      >
        <View className="gap-2 pb-2">
          {SUPPORTED_LOCALES.map((locale) => {
            const active = locale.code === language;
            return (
              <Pressable
                key={locale.code}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setLanguage(locale.code);
                  setVisible(false);
                }}
                className={`flex-row items-center gap-3 rounded-2xl border px-3 py-3 ${
                  active ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
                }`}
              >
                <AppIcon
                  name={active ? 'radiobox-marked' : 'radiobox-blank'}
                  size={18}
                  color={active ? colors.brand : colors.inkMuted}
                />
                <AppText variant="body" className="flex-1">
                  {locale.label}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {locale.shortLabel}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}
