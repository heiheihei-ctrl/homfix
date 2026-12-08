import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { normalizeLocale } from '@/lib/i18n';
import type { AppLocale, LocalizedText } from '@/types';

const FALLBACK_CHAIN: Record<AppLocale, AppLocale[]> = {
  'zh-CN': ['zh-CN'],
  // Traditional readers get Traditional first, then Simplified before English:
  // a half-translated record still reads as Chinese.
  'zh-TW': ['zh-TW', 'zh-CN'],
  ms: ['ms'],
  en: ['en'],
};

function readField(text: LocalizedText, code: AppLocale): string | undefined {
  if (code === 'zh-CN') return text['zh-CN'] ?? text.zh;
  return text[code];
}

/** Worker API sends order skill requirements as ServiceCategory enum codes. */
const SKILL_KEYS: Record<string, string> = {
  AIRCON: 'serviceCategory.aircon',
  APPLIANCE: 'serviceCategory.appliance',
  PLUMBING: 'serviceCategory.plumbing',
  ELECTRICAL: 'serviceCategory.electrical',
  CLEANING: 'serviceCategory.cleaning',
  FURNITURE: 'serviceCategory.furniture',
};

export function localizeText(text: LocalizedText | string | undefined, locale: AppLocale): string {
  if (!text) return '';
  if (typeof text === 'string') return text;

  for (const code of FALLBACK_CHAIN[locale] ?? []) {
    const value = readField(text, code);
    if (value) return value;
  }
  return text.en || text['zh-CN'] || text.zh || text['zh-TW'] || text.ms || '';
}

export function useLocalized() {
  const { t, i18n } = useTranslation();
  const locale = normalizeLocale(i18n.language);

  const tl = useCallback(
    (text: LocalizedText | string | undefined) => localizeText(text, locale),
    [locale],
  );

  // Skill chips are either already-localised text or a ServiceCategory code.
  const tSkill = useCallback(
    (text: LocalizedText | string | undefined) => {
      const raw = typeof text === 'string' ? text : (text?.en ?? '');
      const key = SKILL_KEYS[raw.trim().toUpperCase()];
      return key ? t(key) : localizeText(text, locale);
    },
    [locale, t],
  );

  return { locale, tl, t, tSkill };
}
