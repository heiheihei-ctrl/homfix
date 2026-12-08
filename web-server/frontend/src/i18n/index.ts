import en from './en.json';
import ms from './ms.json';

export const languages = [
  { value: 'zh', label: '简体中文' },
  { value: 'en', label: 'English' },
  { value: 'ms', label: 'Bahasa Melayu' },
] as const;

export type Language = (typeof languages)[number]['value'];

const STORAGE_KEY = 'homfix.admin.language';
const catalogs: Record<Exclude<Language, 'zh'>, Record<string, string>> = { en, ms };

function getLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return languages.find(({ value }) => value === saved)?.value ?? 'zh';
  } catch {
    return 'zh';
  }
}

export const language = getLanguage();
export const htmlLanguage = { zh: 'zh-CN', en: 'en', ms: 'ms' }[language];

export function selectLanguage(value: Language): boolean {
  if (value === language) return true;
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    return false;
  }

  // Reload to initialize module-level menus, forms and charts in the selected language.
  window.location.reload();
  return true;
}

export function translate(message: string, values: readonly unknown[] = []): string {
  const catalog = language === 'zh' ? undefined : catalogs[language];
  const text = catalog && Object.prototype.hasOwnProperty.call(catalog, message)
    ? catalog[message]
    : message;
  if (!values.length) return text;
  return text.replace(/\{(\d+)\}/g, (match, index: string) =>
    Number(index) < values.length ? String(values[Number(index)]) : match,
  );
}
