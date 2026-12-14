import type { Document } from './mobile.utils';

export function resolveWarranty(
  rules: Document[],
  defaultDays: unknown,
  service: { id: string; category?: string; legacyCategory?: string },
): { days: number; terms: string; hasRule: boolean } {
  const active = rules.filter((rule) => (rule.status ?? 'ACTIVE') === 'ACTIVE');
  const legacy = active.filter((rule) => !Array.isArray(rule.serviceIds));
  const match =
    [...active].reverse().find((rule) => Array.isArray(rule.serviceIds) && rule.serviceIds.includes(service.id)) ??
    legacy.find((rule) => rule.category && rule.category === service.category) ??
    legacy.find((rule) => rule.category && rule.category === service.legacyCategory) ??
    legacy.find((rule) => !rule.category);
  const days = Number(match?.days ?? defaultDays ?? 30);
  return {
    days: Number.isSafeInteger(days) && days >= 0 ? days : 30,
    terms: String(match?.terms ?? ''),
    hasRule: Boolean(match),
  };
}

export function effectiveWarrantyUntil(details: Document, policy: { days: number; hasRule?: boolean }) {
  const saved = typeof details.warrantyUntil === 'string' ? details.warrantyUntil : undefined;
  const accepted = Date.parse(String(details.acceptedAt ?? ''));
  if (!saved || !policy.hasRule || !Number.isFinite(accepted)) return saved;
  const savedDeadline = Date.parse(saved);
  if (!Number.isFinite(savedDeadline)) return undefined;
  return new Date(Math.min(savedDeadline, accepted + policy.days * 86_400_000)).toISOString();
}

export function isWithinWarranty(until: unknown, now = Date.now()): boolean {
  return typeof until === 'string' && Date.parse(until) > now;
}
