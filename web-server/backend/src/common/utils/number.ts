/** Prisma.Decimal / string / number 统一转为 number（金额精度 2 位） */
export function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && 'toNumber' in (value as object)) {
    return (value as { toNumber: () => number }).toNumber();
  }
  return Number(value);
}

/** 马来西亚时区（UTC+8）当日 00:00 对应的 UTC 时间 */
export function startOfTodayMY(now = new Date()): Date {
  const offsetMs = 8 * 3600_000;
  const local = new Date(now.getTime() + offsetMs);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - offsetMs);
}

/** 马来西亚时区的 YYYY-MM-DD */
export function formatDateMY(date: Date): string {
  return new Date(date.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

/** 马来西亚时区的 YYYY-MM */
export function formatMonthMY(date: Date): string {
  return formatDateMY(date).slice(0, 7);
}
