import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/locales/en.json';
import ms from '@/locales/ms.json';
import zhCN from '@/locales/zh-CN.json';
import zhTW from '@/locales/zh-TW.json';
import type { AppLocale } from '@/types';

export interface LocaleOption {
  code: AppLocale;
  /** Always shown in the language's own script. */
  nativeLabel: string;
  shortLabel: string;
  /** BCP-47 tag handed to `Intl` formatters. */
  intlTag: string;
}

export const SUPPORTED_LOCALES: LocaleOption[] = [
  { code: 'zh-CN', nativeLabel: '简体中文', shortLabel: '简', intlTag: 'zh-CN' },
  { code: 'zh-TW', nativeLabel: '繁體中文', shortLabel: '繁', intlTag: 'zh-TW' },
  { code: 'en', nativeLabel: 'English', shortLabel: 'EN', intlTag: 'en-MY' },
  { code: 'ms', nativeLabel: 'Bahasa Melayu', shortLabel: 'BM', intlTag: 'ms-MY' },
];

export const LOCALE_CODES = SUPPORTED_LOCALES.map((item) => item.code);

export const DEFAULT_LOCALE: AppLocale = 'en';

/**
 * Device tag → supported locale.
 *
 * Script subtags win over region, because `zh-Hant-MY` users want Traditional
 * even though Malaysia's default Chinese is Simplified.
 */
export function normalizeLocale(value?: string | null): AppLocale {
  if (!value) return DEFAULT_LOCALE;
  const tag = value.replace(/_/g, '-').toLowerCase();
  const [base] = tag.split('-');

  if (base === 'ms') return 'ms';
  if (base === 'en') return 'en';
  if (base !== 'zh') return DEFAULT_LOCALE;

  if (/(^|-)(hant|tw|hk|mo)($|-)/.test(tag)) return 'zh-TW';
  return 'zh-CN';
}

export function deviceLocale(): AppLocale {
  const [first] = getLocales();
  return normalizeLocale(
    first?.languageTag ?? [first?.languageCode, first?.regionCode].filter(Boolean).join('-'),
  );
}

export function intlTagFor(locale: AppLocale): string {
  return SUPPORTED_LOCALES.find((item) => item.code === locale)?.intlTag ?? 'en-MY';
}

export function localeLabel(locale: AppLocale): string {
  return SUPPORTED_LOCALES.find((item) => item.code === locale)?.nativeLabel ?? locale;
}

export const resources = {
  'zh-CN': { translation: zhCN },
  'zh-TW': { translation: zhTW },
  en: { translation: en },
  ms: { translation: ms },
} as const;

/**
 * 开发时修改 `locales/*.json` 会触发 Fast Refresh，但 i18next 的 resource store
 * 是初始化时拷贝进去的，重新执行本模块并不会刷新它，新增文案会一直返回 key。
 * 这里在已初始化时把最新文案重新合并进去。
 */
function refreshResources() {
  for (const [lng, bundle] of Object.entries(resources)) {
    i18n.addResourceBundle(lng, 'translation', bundle.translation, true, true);
  }
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: deviceLocale(),
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: LOCALE_CODES,
    defaultNS: 'translation',
    // `zh-CN` must not fall back to a "zh" resource that does not exist.
    nonExplicitSupportedLngs: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });
} else {
  refreshResources();
}

export function setAppLanguage(locale: AppLocale) {
  if (i18n.language !== locale) {
    void i18n.changeLanguage(locale);
  }
}

export default i18n;
