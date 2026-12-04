const currencyFormatter = new Intl.NumberFormat('en-MY', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number, minimumFractionDigits = 0): string {
  if (minimumFractionDigits === 2 && Number.isFinite(value)) {
    return `RM ${value.toLocaleString('en-MY', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `RM ${formatAmount(value)}`;
}

export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return currencyFormatter.format(value);
}

export function formatCompactCurrency(value: number): string {
  if (value >= 1000) {
    const rounded = Math.round(value / 100) / 10;
    return `RM ${rounded}k`;
  }
  return formatCurrency(value);
}

export function formatPriceRange(value: number, freeLabel: string): string {
  return value <= 0 ? freeLabel : formatCurrency(value);
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const weekdayFormatter = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const dayFormatter = new Intl.DateTimeFormat('en-GB', { day: '2-digit' });

function parseDisplayDate(value?: string | Date): Date | null {
  if (!value) return null;
  const date = value instanceof Date
    ? value
    : new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00' : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | Date): string {
  const date = parseDisplayDate(value);
  return date ? toIsoDate(date).replaceAll('-', '/') : '—';
}

export function formatDateTime(value?: string | Date): string {
  const date = parseDisplayDate(value);
  return date ? `${formatDate(date)} ${timeFormatter.format(date)}` : '—';
}

export function formatWeekday(value: Date): string {
  return weekdayFormatter.format(value);
}

export function formatDayNumber(value: Date): string {
  return dayFormatter.format(value);
}

export function formatTimeRange(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const end = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${formatter.format(date)} – ${formatter.format(end)}`;
}

export function formatRelativeDay(value: string, todayLabel: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);
  if (diffDays <= 0) return todayLabel;
  if (diffDays === 1) return '1d';
  return `${diffDays}d`;
}

export function nextDays(count: number, from = new Date()): Date[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(from);
    date.setDate(from.getDate() + index);
    return date;
  });
}

export function startOfDayIso(date: Date, hour = 9): string {
  const next = new Date(date);
  next.setHours(hour, 0, 0, 0);
  return next.toISOString();
}

export function toIsoDate(value: Date): string {
  const offset = value.getTimezoneOffset();
  const local = new Date(value.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 10);
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
