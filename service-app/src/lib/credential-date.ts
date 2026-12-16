// Expiry is a calendar day. Keep it independent of device date parsing and time zones.
export function normalizeExpiryDate(value: string): string {
  const input = value.trim()
    .replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
    .replace(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/, '$1-$2-$3');
  const parts = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(input);
  if (!parts) return '';

  const [, year, month, day] = parts;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.toISOString().slice(0, 10) === iso ? iso : '';
}

export function readExpiryDate(value?: string): string {
  const raw = value?.trim() ?? '';
  const calendarDay = raw.replace(/[T ]\d{2}:\d{2}.*$/, '');
  return normalizeExpiryDate(calendarDay) || raw;
}

export function displayExpiryDate(value?: string): string {
  const day = readExpiryDate(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.replaceAll('-', '/') : day;
}
