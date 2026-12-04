import i18n from '@/lib/i18n';
import { intlTagFor, normalizeLocale } from '@/lib/i18n';
import type { AppLocale } from '@/types';

/**
 * Dates use YYYY/MM/DD. Amounts and times follow the app's locale.
 */

function currentLocale(locale?: AppLocale): AppLocale {
  return locale ?? normalizeLocale(i18n.language);
}

function tag(locale?: AppLocale): string {
  return intlTagFor(currentLocale(locale));
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormat(
  options: Intl.NumberFormatOptions,
  locale?: AppLocale,
): Intl.NumberFormat | null {
  const key = `${tag(locale)}|${JSON.stringify(options)}`;
  const cached = numberFormatters.get(key);
  if (cached) return cached;
  try {
    const formatter = new Intl.NumberFormat(tag(locale), options);
    numberFormatters.set(key, formatter);
    return formatter;
  } catch {
    return null;
  }
}

function groupThousands(value: string): string {
  const [whole, decimals] = value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimals ? `${grouped}.${decimals}` : grouped;
}

export function formatNumber(value: number, locale?: AppLocale): string {
  if (!Number.isFinite(value)) return '0';
  return numberFormat({ maximumFractionDigits: 2 }, locale)?.format(value) ?? groupThousands(String(value));
}

/** `RM 4,200` — no trailing `.00`, which is how Malaysian quotes are written. */
export function formatCurrency(value: number, locale?: AppLocale): string {
  if (!Number.isFinite(value)) return 'RM 0';
  const formatter = numberFormat(
    {
      style: 'currency',
      currency: 'MYR',
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    },
    locale,
  );
  if (!formatter) return `RM ${groupThousands(String(value))}`;
  return formatter.format(value).replace(/MYR|RM\s?/g, 'RM ').replace(/\s+/g, ' ');
}

/** Compact money for stat tiles, e.g. `RM 8.5k`. */
export function formatCurrencyCompact(value: number, locale?: AppLocale): string {
  if (!Number.isFinite(value)) return 'RM 0';
  if (Math.abs(value) < 10_000) return formatCurrency(value, locale);
  return formatCurrency(Math.round(value / 100) / 10, locale).replace(/RM\s?/, 'RM ') + 'k';
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function parseDisplayDate(time?: string | Date): Date | null {
  if (!time) return null;
  const value = time instanceof Date
    ? time
    : new Date(/^\d{4}-\d{2}-\d{2}$/.test(time) ? time + 'T00:00:00' : time);
  return Number.isNaN(value.getTime()) ? null : value;
}

function date(value: Date, options: Intl.DateTimeFormatOptions, locale?: AppLocale) {
  const key = `${tag(locale)}|${JSON.stringify(options)}`;
  const cached = dateFormatters.get(key);
  const formatter = cached ?? new Intl.DateTimeFormat(tag(locale), options);
  if (!cached) dateFormatters.set(key, formatter);
  return formatter.format(value);
}

function time12h(locale: AppLocale): boolean {
  return locale === 'en' || locale === 'ms';
}

export function formatDate(time?: string | Date): string {
  const value = parseDisplayDate(time);
  return value ? toIsoDate(value).replaceAll('-', '/') : '—';
}

export function formatTime(time?: string | Date, locale?: AppLocale): string {
  const value = parseDisplayDate(time);
  if (!value) return '—';
  const resolved = currentLocale(locale);
  return date(value, { hour: '2-digit', minute: '2-digit', hour12: time12h(resolved) }, locale);
}

export function formatDateTime(time?: string | Date, locale?: AppLocale): string {
  const value = parseDisplayDate(time);
  return value ? `${formatDate(value)} · ${formatTime(value, locale)}` : '—';
}

export const formatSlot = formatDateTime;

/** `4.8` stays a number; this only pins the locale's decimal separator. */
export function formatRating(value: number, locale?: AppLocale): string {
  if (!Number.isFinite(value)) return '—';
  return numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 }, locale)?.format(value) ?? value.toFixed(1);
}

export function toIsoDate(value: Date): string {
  const offset = value.getTimezoneOffset();
  return new Date(value.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function daysFromNow(count: number): Date[] {
  return Array.from({ length: count }, (_, index) => {
    const dateValue = new Date();
    dateValue.setDate(dateValue.getDate() + index);
    return dateValue;
  });
}
