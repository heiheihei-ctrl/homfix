import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export type Document = Record<string, unknown>;

export function chineseDisplayText(value: unknown): string {
  const localized = document(value);
  const choices = [value, localized['zh-CN'], localized.zh, localized['zh-TW'], localized.en, localized.ms];
  for (const choice of choices) {
    if (typeof choice !== 'string') continue;
    const label = choice.trim();
    if (label && label !== '[object Object]') return label;
  }
  return '';
}
export const document = (value: unknown): Document =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Document) : {};
export const records = (value: unknown): Document[] =>
  Array.isArray(value) ? value.map(document) : [];
export const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
export const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export const text = (value: string) => ({ en: value, ms: value, zh: value, 'zh-CN': value });

export function localizedRecordField(record: Document, field: string, fallback = '') {
  const base = typeof record[field] === 'string' ? String(record[field]).trim() : fallback;
  const localeValue = (suffix: string) => {
    const value = record[field + suffix];
    return typeof value === 'string' ? value.trim() || base : base;
  };
  return {
    zh: base, 'zh-CN': base, 'zh-TW': localeValue('ZhTw'),
    en: localeValue('En'), ms: localeValue('Ms'),
  };
}

/** App 端优惠券默认文案：满 RMxx 减 RMxx（无门槛时显示直接减免） */
export const couponTitle = (minSpend: number, value: number, data: Document = {}) => ({
  ...couponDefaultTitle(minSpend, value),
  ...Object.fromEntries([['zh', 'name'], ['zh-CN', 'name'], ['zh-TW', 'nameZhTw'], ['en', 'nameEn'], ['ms', 'nameMs']].flatMap(([locale, field]) => {
    const name = data[field];
    return typeof name === 'string' && name.trim() ? [[locale, name.trim()]] : [];
  })),
});

const couponDefaultTitle = (minSpend: number, value: number) => ({
  en: minSpend > 0 ? `Spend RM${minSpend}, save RM${value}` : `RM${value} off`,
  ms: minSpend > 0 ? `Belanja RM${minSpend}, jimat RM${value}` : `Jimat RM${value}`,
  zh: minSpend > 0 ? `满 RM${minSpend} 减 RM${value}` : `无门槛减 RM${value}`,
  'zh-CN': minSpend > 0 ? `满 RM${minSpend} 减 RM${value}` : `无门槛减 RM${value}`,
  'zh-TW': minSpend > 0 ? `滿 RM${minSpend} 減 RM${value}` : `無門檻減 RM${value}`,
});

/** 解析单个日期（YYYY-MM-DD 或 YYYY-MM-DD HH:mm）为本地时间戳 */
function parseDate(raw: string, endOfDay = false): number | null {
  const matched = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!matched) return null;
  const time = new Date(
    Number(matched[1]),
    Number(matched[2]) - 1,
    Number(matched[3]),
    endOfDay ? 23 : Number(matched[4] ?? 0),
    endOfDay ? 59 : Number(matched[5] ?? 0),
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  ).getTime();
  return Number.isNaN(time) ? null : time;
}

/** 解析「有效期」：`2026-01-01 ~ 2026-12-31`，也兼容单个日期；空值表示长期有效 */
export function validityRange(value: unknown): { start: number; end: number } | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const parts = raw.split(/\s*(?:~|至|—|–)\s*/).filter(Boolean);
  const start = parts[0] ? parseDate(parts[0]) : null;
  const end = parts[1] ? parseDate(parts[1], true) : null;
  if (start === null && end === null) return null;
  return { start: start ?? Number.NEGATIVE_INFINITY, end: end ?? Number.POSITIVE_INFINITY };
}

/** 有效期状态：未设置 / 未开始 / 有效 / 已过期 */
export function validityStatus(value: unknown): 'unlimited' | 'pending' | 'active' | 'expired' {
  const range = validityRange(value);
  if (!range) return 'unlimited';
  const now = Date.now();
  if (now < range.start) return 'pending';
  if (now > range.end) return 'expired';
  return 'active';
}

/** 当前是否在有效期内（未设置有效期视为长期有效） */
export function validNow(value: unknown): boolean {
  const status = validityStatus(value);
  return status === 'unlimited' || status === 'active';
}

/** 有效期截止时间（ISO），用于订单核销校验；无截止日期返回空串 */
export function validityEnd(value: unknown): string {
  const range = validityRange(value);
  return range && Number.isFinite(range.end) ? new Date(range.end).toISOString() : '';
}

/** 有效期开始时间（ISO），无开始日期返回空串 */
export function validityStart(value: unknown): string {
  const range = validityRange(value);
  return range && Number.isFinite(range.start) ? new Date(range.start).toISOString() : '';
}
export const page = <T>(items: T[]) => ({ items, total: items.length });
export const identifier = (value: unknown): string => String(value ?? '');
export function required(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException(`${field} is required.`);
  }
  return value.trim();
}
export function money(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new BadRequestException('Invalid amount.');
  }
  return Math.round(value * 100) / 100;
}
export function phoneNumber(value: unknown): string {
  let digits = required(value, 'phone').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `60${digits.slice(1)}`;
  if (!/^\d{9,15}$/.test(digits)) throw new BadRequestException('Invalid phone number.');
  return `+${digits}`;
}
