import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/locales/en.json';
import ms from '@/locales/ms.json';
import zhTW from '@/locales/zh-TW.json';
import zh from '@/locales/zh.json';
import type { AppLocale } from '@/types';

export const SUPPORTED_LOCALES: {
  code: AppLocale;
  label: string;
  shortLabel: string;
}[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'ms', label: 'Bahasa Melayu', shortLabel: 'BM' },
  { code: 'zh', label: '简体中文', shortLabel: '简' },
  { code: 'zh-TW', label: '繁體中文', shortLabel: '繁' },
];

export const LOCALE_CODES = SUPPORTED_LOCALES.map((item) => item.code);

/**
 * 设备语言 → 支持的语言。
 *
 * 繁体优先于地区判断：`zh-Hant-MY` 用户要繁体，而马来西亚的默认中文是简体。
 * 也兼容直接存成 `zh-CN` / `zh-TW` 的旧值。
 */
export function normalizeLocale(value?: string | null): AppLocale {
  if (!value) return 'en';
  const tag = value.replace(/_/g, '-').toLowerCase();
  const [base] = tag.split('-');
  if (base === 'ms') return 'ms';
  if (base === 'en') return 'en';
  if (base !== 'zh') return 'en';
  if (/(^|-)(hant|tw|hk|mo)($|-)/.test(tag)) return 'zh-TW';
  return 'zh';
}

export function deviceLocale(): AppLocale {
  const locale = getLocales()[0];
  return normalizeLocale(locale?.languageTag ?? locale?.languageCode);
}

export const resources = {
  en: { translation: en },
  ms: { translation: ms },
  zh: { translation: zh },
  'zh-TW': { translation: zhTW },
} as const;

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: deviceLocale(),
    fallbackLng: 'en',
    supportedLngs: LOCALE_CODES,
    defaultNS: 'translation',
    // `zh` / `zh-TW` 不能互相回退成不存在的 `zh-Hant` 资源
    nonExplicitSupportedLngs: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });
} else {
  // 开发时热更新语言包：i18n 已初始化过，重新注册资源并通知订阅者重渲染，避免新增 key 仍显示原始 key
  for (const [lng, bundle] of Object.entries(resources)) {
    i18n.addResourceBundle(lng, 'translation', bundle.translation, true, true);
  }
  i18n.emit('languageChanged', i18n.language);
}

export function setAppLanguage(locale: AppLocale) {
  if (i18n.language !== locale) {
    void i18n.changeLanguage(locale);
  }
}

export default i18n;
