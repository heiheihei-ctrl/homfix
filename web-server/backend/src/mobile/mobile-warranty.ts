import type { Document } from './mobile.utils';

export function resolveWarranty(
  rules: Document[],
  defaultDays: unknown,
  service: { id: string; category?: string; legacyCategory?: string },
): { days: number; terms: string } {
  const active = rules.filter((rule) => (rule.status ?? 'ACTIVE') === 'ACTIVE');
  const legacy = active.filter((rule) => !Array.isArray(rule.serviceIds));
  const match =
    active.find((rule) => Array.isArray(rule.serviceIds) && rule.serviceIds.includes(service.id)) ??
    legacy.find((rule) => rule.category && rule.category === service.category) ??
    legacy.find((rule) => rule.category && rule.category === service.legacyCategory) ??
    legacy.find((rule) => !rule.category);
  const days = Number(match?.days ?? defaultDays ?? 30);
  return {
    days: Number.isSafeInteger(days) && days >= 0 ? days : 30,
    terms: String(match?.terms ?? ''),
  };
}

export function isWithinWarranty(until: unknown, now = Date.now()): boolean {
  return typeof until === 'string' && Date.parse(until) > now;
}
