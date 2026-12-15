import type { ServiceInput, ServiceItem } from '@/api/modules';
import type { ContentLanguage } from '@/components/LocalizedFields';
import defaults from './acceptance-translations.json';

type Field = 'acceptanceItems' | 'acceptanceIssueOptions';
type AcceptanceRow = Record<ContentLanguage, string>;
export type ServiceForm = Omit<ServiceInput, Field> & Record<Field, AcceptanceRow[]>;
export const locales = ['zh-TW', 'en', 'ms'] as const;

export function suggested(zh: string) {
  const key = zh.trim() as keyof typeof defaults;
  return Object.prototype.hasOwnProperty.call(defaults, key) ? defaults[key] : undefined;
}

export function acceptanceRows(item: ServiceItem, field: Field): AcceptanceRow[] {
  return (item[field] ?? []).map((zh, i) => {
    const row = { zh, 'zh-TW': '', en: '', ms: '' };
    for (const locale of locales) {
      const list = item.localizedContent?.[field]?.[locale];
      row[locale] = (Array.isArray(list) && list[i]) || suggested(zh)?.[locale] || '';
    }
    return row;
  });
}

export function serializeAcceptance(values: ServiceForm) {
  const localizedContent = { ...values.localizedContent };
  const serialize = (field: Field) => {
    const unique = new Map<string, AcceptanceRow>();
    for (const row of values[field] ?? []) {
      const zh = row.zh.trim();
      if (zh && !unique.has(zh)) unique.set(zh, row);
    }
    localizedContent[field] = Object.fromEntries(locales.map(locale =>
      [locale, Array.from(unique.values(), row => row[locale]?.trim() ?? '')],
    ));
    return [...unique.keys()];
  };
  return {
    acceptanceItems: serialize('acceptanceItems'),
    acceptanceIssueOptions: serialize('acceptanceIssueOptions'),
    localizedContent,
  };
}
