import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { normalizeLocale } from '@/lib/i18n';
import type { AppLocale, LocalizedText } from '@/types';

import { malayLabel } from './malay-label';

export function localizeText(text: LocalizedText | string | undefined, locale: AppLocale): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  // 繁体优先用后台提供的 zh-TW，没有则回退简体，再到英文
  if (locale === 'zh-TW') return text['zh-TW'] || text.zh || text.en;
  return text[locale] || text.en || text.zh || text['zh-TW'] || text.ms || '';
}

export function useLocalized() {
  const { i18n } = useTranslation();
  const locale = normalizeLocale(i18n.language);

  const tl = useCallback(
    (text: LocalizedText | string | undefined) => localizeText(text, locale),
    [locale],
  );

  const label = useCallback(
    (value: LocalizedText | string | undefined, fallback = 'Perkhidmatan') =>
      locale === 'ms' ? malayLabel(value, fallback) : tl(value),
    [locale, tl],
  );

  return { locale, tl, label };
}
