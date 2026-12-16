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

export const MALAYSIA_TIME_ZONE_LABEL = 'MYT (UTC+08:00)';

const malaysiaTimeZone = 'Asia/Kuala_Lumpur';
const malaysiaOffset = '+08:00';
const hourMs = 60 * 60 * 1000;
const dayMs = 24 * hourMs;
const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
const localTimestamp = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

const dateFormatter = new Intl.DateTimeFormat('en-MY', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: malaysiaTimeZone,
});
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: malaysiaTimeZone,
});
const weekdayFormatter = new Intl.DateTimeFormat('en-MY', {
  weekday: 'short',
  timeZone: malaysiaTimeZone,
});
const dayFormatter = new Intl.DateTimeFormat('en-MY', {
  day: '2-digit',
  timeZone: malaysiaTimeZone,
});

function parseDisplayDate(value?: string | Date): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const input = value.trim();
  if (!input) return null;
  const timestamp = dateOnly.test(input)
    ? `${input}T00:00:00${malaysiaOffset}`
    : localTimestamp.test(input)
      ? `${input.replace(' ', 'T')}${malaysiaOffset}`
      : input;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | Date): string {
  const date = parseDisplayDate(value);
  return date ? dateFormatter.format(date) : '—';
}

export function formatTime(value?: string | Date): string {
  const date = parseDisplayDate(value);
  return date ? timeFormatter.format(date) : '—';
}

export function formatDateTime(value?: string | Date): string {
  const date = parseDisplayDate(value);
  return date ? `${formatDate(date)}, ${formatTime(date)}` : '—';
}

export function formatWeekday(value: Date): string {
  return weekdayFormatter.format(value);
}

export function formatDayNumber(value: Date): string {
  return dayFormatter.format(value);
}

const bookingWindows = [
  { hour: 0, label: '00:00 – 08:00' },
  { hour: 8, label: '08:00 – 16:00' },
  { hour: 16, label: '16:00 – 24:00' },
] as const;

export function bookingStarts(day: Date) {
  const midnight = startOfMalaysiaDay(day);
  return bookingWindows.map(({ hour }) => midnight + hour * hourMs);
}

export function nextBookingStart(now: number) {
  const starts = bookingStarts(new Date(now));
  return starts.find((start) => start > now) ?? starts[0] + dayMs;
}

export function formatTimeRange(value?: string | Date): string {
  const date = parseDisplayDate(value);
  if (!date) return '—';
  const elapsed = date.getTime() - startOfMalaysiaDay(date);
  return bookingWindows.find(({ hour }) => elapsed === hour * hourMs)?.label ?? formatTime(date);
}

export function formatBookingDateTime(value?: string | Date): string {
  const date = parseDisplayDate(value);
  return date ? `${formatDate(date)}, ${formatTimeRange(date)}` : '—';
}

export function formatRelativeDay(value: string, todayLabel: string): string {
  const date = parseDisplayDate(value);
  if (!date) return '';
  const diffDays = (startOfMalaysiaDay(new Date()) - startOfMalaysiaDay(date)) / dayMs;
  if (diffDays <= 0) return todayLabel;
  if (diffDays === 1) return '1d';
  return `${diffDays}d`;
}

function startOfMalaysiaDay(value: Date): number {
  return Date.parse(`${toIsoDate(value)}T00:00:00${malaysiaOffset}`);
}

export function nextDays(count: number, from = new Date()): Date[] {
  const first = startOfMalaysiaDay(from);
  return Array.from({ length: count }, (_, index) => new Date(first + index * dayMs));
}

export function startOfDayIso(date: Date, hour = 9): string {
  return new Date(startOfMalaysiaDay(date) + hour * hourMs).toISOString();
}

export function toIsoDate(value: Date): string {
  // Malaysia uses UTC+08:00 year-round.
  return new Date(value.getTime() + 8 * hourMs).toISOString().slice(0, 10);
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
