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

const ENGLISH_SKILLS: Record<string, string> = {
  空调: 'Air conditioning', 水电: 'Plumbing and electrical', 电工: 'Electrical',
  保洁: 'Cleaning', 木工: 'Carpentry', 家电: 'Appliances', 锁具: 'Locksmithing',
  油漆: 'Painting', 泥水: 'Masonry', 搬家: 'Moving', 空间设计: 'Space planning', 软装设计: 'Interior styling',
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
      if (key) return t(key);
      const localized = localizeText(text, locale);
      return locale === 'en' && /\p{Script=Han}/u.test(localized) ? ENGLISH_SKILLS[localized] ?? '' : localized;
    },
    [locale, t],
  );

  return { locale, tl, t, tSkill };
}
