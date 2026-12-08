import { language } from '@/i18n';

const numberFormatter = new Intl.NumberFormat('en-MY');
const compactFormatter = new Intl.NumberFormat(language === 'ms' ? 'ms-MY' : 'en-MY', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** 千分位数字 */
export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

/** 马来西亚林吉特金额，如 RM 3,284,600 */
export function formatCurrency(value: number, precision = 0): string {
  return `RM ${new Intl.NumberFormat('en-MY', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(value)}`;
}

/** 大额简写：1,234,567 -> 123.5万 */
export function formatCompact(value: number): string {
  if (language !== 'zh') return compactFormatter.format(value);
  if (Math.abs(value) >= 10_000_000) return `${(value / 10_000_000).toFixed(2)}千万`;
  if (Math.abs(value) >= 10_000) return `${(value / 10_000).toFixed(1)}万`;
  return formatNumber(value);
}
