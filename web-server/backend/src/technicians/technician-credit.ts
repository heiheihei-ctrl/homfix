import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { document, json, records } from '../mobile/mobile.utils';
import { recordTechnicianReminder } from '../management/message-reminder-events';

export const CREDIT_EVENTS = {
  TECH_REJECT_TASK: '技师拒单',
  TECH_CANCEL_AFTER_ACCEPT: '接单后无理由取消',
  USER_5_STAR_REVIEW: '获得用户五星好评',
  TECH_REQUIRED_COURSE_COMPLETED: '完成必修课学习',
} as const;

export type CreditEvent = keyof typeof CREDIT_EVENTS;
type CreditRule = { event: CreditEvent; name: string; points: number; dailyLimit: number; enabled: boolean; note: string };
type CreditSettings = { initial: number; maximum: number; threshold: number; rules: CreditRule[] };
const CONFIG_ID = 'technician-credit-rules';
const defaults: CreditSettings = {
  initial: 100, maximum: 120, threshold: 60,
  rules: [
    { event: 'TECH_REJECT_TASK', name: CREDIT_EVENTS.TECH_REJECT_TASK, points: -2, dailyLimit: 0, enabled: true, note: '' },
    { event: 'TECH_CANCEL_AFTER_ACCEPT', name: CREDIT_EVENTS.TECH_CANCEL_AFTER_ACCEPT, points: -10, dailyLimit: 0, enabled: true, note: '' },
    { event: 'USER_5_STAR_REVIEW', name: CREDIT_EVENTS.USER_5_STAR_REVIEW, points: 2, dailyLimit: 2, enabled: true, note: '' },
  ],
};

export async function readCreditSettings(db: Pick<Prisma.TransactionClient, 'managementRecord'>) {
  const record = await db.managementRecord.findUnique({ where: { id: CONFIG_ID } });
  return record ? record.data as unknown as CreditSettings : defaults;
}

function integer(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new BadRequestException('Invalid credit point value.');
  }
  return value;
}

function optionalText(value: unknown, max: number) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.trim().length > max) {
    throw new BadRequestException('Invalid credit rule text.');
  }
  return value.trim();
}

export async function saveCreditSettings(
  db: Pick<Prisma.TransactionClient, 'managementRecord'>,
  body: unknown,
) {
  const input = document(body);
  const maximum = integer(input.maximum, 1, 10000);
  const initial = integer(input.initial, 0, maximum);
  const threshold = integer(input.threshold, 0, maximum);
  if (!Array.isArray(input.rules) || input.rules.length > Object.keys(CREDIT_EVENTS).length) {
    throw new BadRequestException('Invalid credit rules.');
  }
  const events = new Set<CreditEvent>();
  const rules = records(input.rules).map((rule): CreditRule => {
    const event = rule.event as CreditEvent;
    const name = optionalText(rule.name, 80);
    const points = integer(rule.points, -10000, 10000);
    if (!Object.hasOwn(CREDIT_EVENTS, event) || events.has(event) || !name || !points ||
        typeof rule.enabled !== 'boolean') throw new BadRequestException('Invalid or duplicate credit rule.');
    events.add(event);
    return {
      event, name, points, enabled: rule.enabled, dailyLimit: integer(rule.dailyLimit, 0, 1000),
      note: optionalText(rule.note, 500),
    };
  });
  const settings = { initial, maximum, threshold, rules };
  await db.managementRecord.upsert({
    where: { id: CONFIG_ID },
    create: { id: CONFIG_ID, module: CONFIG_ID, data: json(settings) },
    update: { data: json(settings) },
  });
  return settings;
}

export function creditBalance(profile: unknown, settings: CreditSettings) {
  const score = document(profile).creditScore;
  return typeof score === 'number' && Number.isFinite(score) ? score : settings.initial;
}

const ledgerModule = (technicianId: number) => `technician-credit:${technicianId}`;
const MALAYSIA_OFFSET_MS = 8 * 60 * 60 * 1000;

export async function readTechnicianCredit(
  db: Pick<Prisma.TransactionClient, 'managementRecord' | 'mobileAccount'>,
  technicianId: number,
) {
  const [settings, account, rows] = await Promise.all([
    readCreditSettings(db),
    db.mobileAccount.findUnique({ where: { technicianId }, select: { profile: true } }),
    db.managementRecord.findMany({ where: { module: ledgerModule(technicianId) }, orderBy: { createdAt: 'desc' } }),
  ]);
  const entries = rows.map((row) => ({ ...document(row.data), id: row.id, at: row.createdAt.toISOString() }));
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const changes = entries.filter((entry) => Date.parse(entry.at) >= since)
    .map((entry) => Number(document(entry).delta));
  return {
    score: creditBalance(account?.profile, settings),
    initial: settings.initial, maximum: settings.maximum, threshold: settings.threshold,
    added: changes.reduce((sum, delta) => sum + Math.max(0, delta), 0),
    deducted: changes.reduce((sum, delta) => sum + Math.min(0, delta), 0),
    entries,
  };
}

type CreditChange = {
  technicianId: number;
  source: string;
  orderNo?: string;
} & (
  { event: CreditEvent; reason?: string } |
  { event: 'MANUAL'; points: number; reason: string; actor: string }
);

export async function applyTechnicianCredit(db: Prisma.TransactionClient, change: CreditChange) {
  const { technicianId, event, source } = change;
  await db.$queryRaw`SELECT id FROM mobile_accounts WHERE "technicianId" = ${technicianId} FOR UPDATE`;
  const account = await db.mobileAccount.findUnique({ where: { technicianId } });
  if (!account) {
    if (event === 'MANUAL') throw new BadRequestException('The technician has no linked mobile account.');
    return;
  }
  const settings = await readCreditSettings(db);
  const score = creditBalance(account.profile, settings);
  const module = ledgerModule(technicianId);
  const id = event === 'MANUAL' ? randomUUID() : `${module}:${event}:${source}`;
  if (await db.managementRecord.findUnique({ where: { id } })) return score;
  const rule = event === 'MANUAL' ? undefined : settings.rules.find((entry) => entry.event === event);
  if (event !== 'MANUAL' && !rule?.enabled) return score;
  if (rule?.dailyLimit) {
    const day = Date.now() + MALAYSIA_OFFSET_MS;
    const start = new Date(Math.floor(day / 86_400_000) * 86_400_000 - MALAYSIA_OFFSET_MS);
    const count = await db.managementRecord.count({
      where: { module, createdAt: { gte: start }, data: { path: ['event'], equals: event } },
    });
    if (count >= rule.dailyLimit) return score;
  }
  const points = event === 'MANUAL' ? integer(change.points, -10000, 10000) : rule!.points;
  const reason = optionalText(change.reason, 500);
  if (!points || (event === 'MANUAL' && !reason)) throw new BadRequestException('An adjustment and reason are required.');
  const after = points < 0 ? Math.max(0, score + points) : Math.max(score, Math.min(settings.maximum, score + points));
  await db.mobileAccount.update({
    where: { id: account.id }, data: { profile: json({ ...document(account.profile), creditScore: after }) },
  });
  const entry = await db.managementRecord.create({
    data: { id, module, data: json({
      event, name: rule?.name ?? '手动调整信用分', delta: after - score, before: score, after,
      orderNo: change.orderNo, reason, actor: event === 'MANUAL' ? change.actor : 'System',
    }) },
  });
  if (after !== score) {
    await recordTechnicianReminder(db, account.id, {
      id: entry.id,
      triggerNode: 'TECH_CREDIT_CHANGE',
      occurredAt: entry.createdAt,
      orderNo: change.orderNo,
      details: { before: score, after, delta: after - score, reason: reason || rule?.name },
    });
  }
  return after;
}
