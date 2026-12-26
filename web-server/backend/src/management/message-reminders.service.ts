import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  MessageReminderRecord,
  MessageReminderRule,
  MobileAccount,
  Order,
  Prisma,
  ServiceCategory,
} from '@prisma/client';
import { createHash } from 'node:crypto';
import { coordinates } from '../mobile/mobile-arrival';
import { type Document, document, json, records } from '../mobile/mobile.utils';
import { PrismaService } from '../prisma/prisma.service';

type Locale = 'zh' | 'zh-TW' | 'en' | 'ms';
type ReminderAudience = 'user' | 'technician' | 'both';

const LOCALES: Locale[] = ['zh', 'zh-TW', 'en', 'ms'];
const AUDIENCES: ReminderAudience[] = ['user', 'technician', 'both'];
const TRIGGER_NODES = [
  'ORDER_BEFORE_VISIT',
  'TECH_CREDIT_CHANGE',
  'TECH_COMMISSION_SETTLED',
  'TECH_WITHDRAW_APPROVED',
] as const;
const DISPLAY_MODES = ['in_app', 'popup', 'message_center'] as const;
const BUTTON_ACTIONS = ['view_order', 'navigate', 'contact', 'contact_platform'] as const;
const POPUP_STYLES = ['classic', 'compact', 'highlight'] as const;
const ORDER_TYPES = new Set<string>(['all', ...Object.values(ServiceCategory)]);
const MAX_ADVANCE_MINUTES = 60 * 24 * 30;
const MALAYSIA_OFFSET_MINUTES = 8 * 60;

function object(value: unknown): Document {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Document)
    : {};
}

function cleanString(value: unknown, label: string, max: number, required = true): string {
  if (value == null && !required) return '';
  if (typeof value !== 'string') throw new BadRequestException(`${label}格式不正确`);
  const result = value.trim();
  if (required && !result) throw new BadRequestException(`请填写${label}`);
  if (result.length > max) throw new BadRequestException(`${label}最多 ${max} 个字符`);
  return result;
}

function integer(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequestException(`${label}必须是 ${min}–${max} 的整数`);
  }
  return value;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function uniqueStrings(value: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))].filter((entry) =>
    allowed.has(entry),
  );
}

function stringList(value: unknown, allowed?: Set<string>, max = 100): string[] {
  if (!Array.isArray(value)) return [];
  const result = [...new Set(value.filter((entry): entry is string => typeof entry === 'string').map((entry) => entry.trim()).filter(Boolean))];
  if (result.length > max) throw new BadRequestException(`最多允许 ${max} 项`);
  if (allowed && result.some((entry) => !allowed.has(entry))) throw new BadRequestException('存在不支持的配置项');
  return result;
}

function localeValue(locale: string): Locale {
  const lower = locale.toLowerCase();
  if (lower.includes('zh-tw') || lower.includes('zh-hk') || lower.includes('zh-hant')) return 'zh-TW';
  if (lower.startsWith('zh')) return 'zh';
  if (lower.startsWith('ms')) return 'ms';
  return 'en';
}

function localizedText(value: string, fallback?: Partial<Record<Locale, string>>): Record<string, string> {
  const zh = fallback?.zh ?? value;
  return {
    zh,
    'zh-CN': zh,
    'zh-TW': fallback?.['zh-TW'] ?? zh,
    en: fallback?.en ?? zh,
    ms: fallback?.ms ?? zh,
  };
}

function templatePack(raw: unknown): Record<Locale, { title: string; body: string }> | Record<string, { title: string; body: string }> {
  const source = object(raw);
  const parsed: Partial<Record<Locale, { title: string; body: string }>> = {};
  for (const locale of LOCALES) {
    const entry = object(source[locale]);
    const title = cleanString(entry.title, `${locale} 标题`, 120, false);
    const body = cleanString(entry.body, `${locale} 正文`, 1000, false);
    if (title || body) parsed[locale] = { title, body };
  }
  if (!parsed.zh?.title || !parsed.zh?.body) {
    throw new BadRequestException('请填写简体中文的弹窗标题和正文');
  }
  for (const locale of LOCALES) {
    const fallback = parsed[locale] ?? parsed.zh;
    parsed[locale] = { title: fallback.title, body: fallback.body };
  }
  return parsed as Record<Locale, { title: string; body: string }>;
}

function listFromJson(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function legacyLocalized(value: unknown): { title: string; body: string } {
  const entry = object(value);
  return {
    title: typeof entry.title === 'string' ? entry.title : '',
    body: typeof entry.body === 'string' ? entry.body : '',
  };
}

function malaysiaMinutes(date: Date): number {
  return (date.getUTCHours() * 60 + date.getUTCMinutes() + MALAYSIA_OFFSET_MINUTES) % 1440;
}

function parseClock(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

function quietHourList(value: unknown): Document {
  const source = object(value);
  return {
    enabled: source.enabled === true,
    start: parseClock(source.start, '22:00'),
    end: parseClock(source.end, '08:00'),
  };
}

function inQuietHours(value: unknown, now: Date): boolean {
  const quiet = quietHourList(value);
  if (!quiet.enabled) return false;
  const [startHour, startMinute] = String(quiet.start).split(':').map(Number);
  const [endHour, endMinute] = String(quiet.end).split(':').map(Number);
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  const current = malaysiaMinutes(now);
  if (start === end) return false;
  return start < end ? current >= start && current < end : current >= start || current < end;
}

function formatTime(value: string | Date, locale: Locale): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const tag = locale === 'zh-TW' ? 'zh-TW' : locale === 'zh' ? 'zh-CN' : locale;
  try {
    return new Intl.DateTimeFormat(tag, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kuala_Lumpur',
    }).format(date);
  } catch {
    return date.toISOString().replace('T', ' ').slice(0, 16);
  }
}

function renderTemplate(
  templates: unknown,
  locale: Locale,
  snapshot: Document,
): { title: string; body: string } {
  const source = object(templates);
  const chosen = object(source[locale]);
  const fallback = object(source.zh);
  const title = typeof chosen.title === 'string' && chosen.title ? chosen.title : String(fallback.title ?? '');
  const body = typeof chosen.body === 'string' && chosen.body ? chosen.body : String(fallback.body ?? '');
  const scheduledAt = typeof snapshot.scheduledAt === 'string' ? snapshot.scheduledAt : '';
  const formattedTime = formatTime(scheduledAt, locale);
  const replacements: Record<string, string> = {
    serviceName: String(snapshot.serviceName ?? ''),
    technicianName: String(snapshot.technicianName ?? ''),
    customerName: String(snapshot.customerName ?? ''),
    address: String(snapshot.address ?? ''),
    orderNo: String(snapshot.orderNo ?? ''),
    phone: String(snapshot.phone ?? ''),
    before: String(snapshot.before ?? ''),
    after: String(snapshot.after ?? ''),
    delta: String(snapshot.delta ?? ''),
    reason: String(snapshot.reason ?? ''),
    amount: String(snapshot.amount ?? ''),
    status: String(snapshot.status ?? ''),
    time: formattedTime,
    scheduledAt: formattedTime,
  };
  const aliases: Record<string, string> = {
    服务名称: replacements.serviceName,
    服务项目: replacements.serviceName,
    预约时间: replacements.time,
    上门时间: replacements.time,
    服务时间: replacements.time,
    时间: replacements.time,
    技师姓名: replacements.technicianName,
    师傅姓名: replacements.technicianName,
    技师: replacements.technicianName,
    师傅: replacements.technicianName,
    订单号: replacements.orderNo,
    客户姓名: replacements.customerName,
    顾客姓名: replacements.customerName,
    地址: replacements.address,
    服务地址: replacements.address,
    联系电话: replacements.phone,
    手机号: replacements.phone,
  };
  const values = { ...replacements, ...aliases };
  const interpolate = (value: string) => value.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\{\s*([^{}]+?)\s*\}/g,
    (match, variableKey: string | undefined, literalKey: string | undefined) => {
      const key = variableKey ?? literalKey;
      return key != null && Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match;
    },
  );
  return { title: interpolate(title), body: interpolate(body) };
}

function contextFor(order: Pick<Order, 'scheduledAt' | 'technicianId' | 'updatedAt'>, deduplicate: boolean): string {
  const base = [
    order.scheduledAt?.toISOString() ?? '',
    order.technicianId == null ? '' : String(order.technicianId),
    deduplicate ? '' : order.updatedAt.toISOString(),
  ].join('|');
  return createHash('sha256').update(base).digest('hex').slice(0, 48);
}

function allowedButtonsFor(audience: 'user' | 'technician', value: unknown): string[] {
  const allowed = audience === 'user'
    ? new Set<string>(['view_order', 'contact', 'contact_platform'])
    : new Set<string>(['view_order', 'navigate']);
  return stringList(value, new Set(BUTTON_ACTIONS)).filter((button) => allowed.has(button));
}

function normalizeTemplatesForOutput(value: unknown): Record<string, { title: string; body: string }> {
  const source = object(value);
  const result: Record<string, { title: string; body: string }> = {};
  for (const locale of LOCALES) result[locale] = legacyLocalized(source[locale]);
  return result;
}

@Injectable()
export class MessageRemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [rules, todayTriggers, acknowledgedToday, failedToday] = await Promise.all([
      this.prisma.messageReminderRule.findMany({ orderBy: [{ enabled: 'desc' }, { id: 'asc' }] }),
      this.prisma.messageReminderRecord.count({ where: { createdAt: { gte: start } } }),
      this.prisma.messageReminderRecord.count({
        where: { status: 'ACKNOWLEDGED', acknowledgedAt: { gte: start } },
      }),
      this.prisma.messageReminderRecord.count({
        where: { status: 'FAILED', createdAt: { gte: start } },
      }),
    ]);
    return {
      rules: rules.map((rule) => this.ruleView(rule)),
      stats: {
        enabledRules: rules.filter((rule) => rule.enabled).length,
        todayTriggers,
        acknowledged: acknowledgedToday,
        failed: failedToday,
      },
    };
  }

  async save(input: unknown, id?: number) {
    const body = object(input);
    const existing = id == null
      ? null
      : await this.prisma.messageReminderRule.findUnique({ where: { id } });
    if (id != null && !existing) throw new NotFoundException('提醒规则不存在');

    const code = (existing?.code ?? cleanString(body.code, '规则 code', 64)).toUpperCase();
    if (!/^[A-Z0-9_]+$/.test(code)) throw new BadRequestException('规则 code 只能包含大写字母、数字和下划线');

    const audience = cleanString(body.audience, '提醒对象', 20) as ReminderAudience;
    if (!AUDIENCES.includes(audience)) throw new BadRequestException('提醒对象无效');

    const triggerNode = cleanString(body.triggerNode, '触发节点', 64);
    if (!TRIGGER_NODES.includes(triggerNode as (typeof TRIGGER_NODES)[number])) {
      throw new BadRequestException('触发节点无效');
    }
    if (triggerNode !== 'ORDER_BEFORE_VISIT' && audience === 'user') {
      throw new BadRequestException('此触发节点需要选择技师作为提醒对象');
    }

    const orderTypes = stringList(body.orderTypes, ORDER_TYPES, 20);
    if (!orderTypes.length) orderTypes.push('all');
    if (orderTypes.includes('all')) orderTypes.splice(0, orderTypes.length, 'all');

    const rawAdvances = triggerNode !== 'ORDER_BEFORE_VISIT'
      ? [0]
      : Array.isArray(body.advanceMinutes) ? body.advanceMinutes : [];
    const advanceMinutes = [...new Set(rawAdvances.map((value) =>
      integer(value, '提前时长', 0, MAX_ADVANCE_MINUTES),
    ))].sort((a, b) => b - a);
    if (!advanceMinutes.length) throw new BadRequestException('请至少设置一个提前时长');

    const displayModes = stringList(body.displayModes, new Set(DISPLAY_MODES), DISPLAY_MODES.length);
    if (!displayModes.length) throw new BadRequestException('请至少选择一种展示方式');

    const popupStyle = cleanString(body.popupStyle ?? 'classic', '弹窗样式', 32) || 'classic';
    if (!(POPUP_STYLES as readonly string[]).includes(popupStyle)) throw new BadRequestException('弹窗样式无效');

    const buttons = stringList(body.buttons, new Set(BUTTON_ACTIONS), BUTTON_ACTIONS.length);
    const templates = templatePack(body.templates);
    const retryCount = integer(body.retryCount ?? 3, '失败重试次数', 0, 10);
    const hasPopup = displayModes.includes('popup');
    const requireConfirm = (hasPopup || displayModes.includes('in_app')) && booleanValue(body.requireConfirm, false);
    const maskClosable = hasPopup && !requireConfirm && booleanValue(body.maskClosable, true);

    const data = {
      name: cleanString(body.name, '规则名称', 100),
      code,
      reminderType: cleanString(body.reminderType, '提醒类型', 40),
      audience,
      triggerNode,
      orderTypes: json(triggerNode === 'TECH_WITHDRAW_APPROVED' ? ['all'] : orderTypes),
      advanceMinutes: json(advanceMinutes),
      displayModes: json(displayModes),
      popupStyle,
      requireConfirm,
      maskClosable,
      buttons: json(buttons),
      templates: json(templates),
      quietHours: json(quietHourList(body.quietHours)),
      enabled: booleanValue(body.enabled, existing?.enabled ?? true),
      reTriggerOnChange: booleanValue(body.reTriggerOnChange, true),
      voidOnCancel: booleanValue(body.voidOnCancel, true),
      deduplicate: booleanValue(body.deduplicate, true),
      retryOnFailure: booleanValue(body.retryOnFailure, true),
      retryCount,
    };

    try {
      const saved = id == null
        ? await this.prisma.messageReminderRule.create({ data })
        : await this.prisma.messageReminderRule.update({ where: { id }, data });
      return this.ruleView(saved);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('规则 code 已存在');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('提醒规则不存在');
      }
      throw error;
    }
  }

  async setEnabled(id: number, enabled: boolean) {
    return this.prisma.messageReminderRule
      .update({ where: { id }, data: { enabled } })
      .then((rule) => this.ruleView(rule))
      .catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new NotFoundException('提醒规则不存在');
        }
        throw error;
      });
  }

  async remove(id: number) {
    const { count } = await this.prisma.messageReminderRule.deleteMany({ where: { id } });
    if (!count) throw new NotFoundException('提醒规则不存在');
    return { success: true };
  }

  async recordsForRule(ruleId: number) {
    const rule = await this.prisma.messageReminderRule.findUnique({
      where: { id: ruleId },
      select: { id: true, name: true, code: true },
    });
    if (!rule) throw new NotFoundException('提醒规则不存在');
    const rows = await this.prisma.messageReminderRecord.findMany({
      where: { ruleId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return {
      rule,
      items: rows.map((row) => ({
        ...row,
        snapshot: object(row.snapshot),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        scheduledFor: row.scheduledFor.toISOString(),
        dueAt: row.dueAt.toISOString(),
        acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
      })),
      total: rows.length,
    };
  }

  async pendingFor(account: MobileAccount, language = 'zh') {
    const audience = account.kind === 'worker' ? 'technician' : 'user';
    const locale = localeValue(language);
    const now = new Date();
    const enabledRules = await this.prisma.messageReminderRule.findMany({
      where: {
        enabled: true,
        audience: { in: [audience, 'both'] },
      },
    });

    await this.retryFailed(account.id, enabledRules);
    await this.voidStaleRecords(account, now);

    const rules = enabledRules.filter((rule) => rule.triggerNode === 'ORDER_BEFORE_VISIT');

    const maxAdvance = Math.max(...rules.flatMap((rule) => this.ruleNumbers(rule.advanceMinutes)), 0);
    const horizon = new Date(now.getTime() + Math.min(maxAdvance + 5, MAX_ADVANCE_MINUTES) * 60_000);
    // Allow a zero-minute reminder to reach the next client poll after the appointment starts.
    const appointmentGraceStart = new Date(now.getTime() - 5 * 60_000);
    const orders = rules.length ? await this.prisma.order.findMany({
      where: {
        ...(audience === 'user'
          ? { customerId: account.id }
          : { technicianId: account.technicianId ?? -1 }),
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        scheduledAt: { gt: appointmentGraceStart, lte: horizon },
      },
      orderBy: { scheduledAt: 'asc' },
    }) : [];
    const technicianIds = [...new Set(orders.map((order) => order.technicianId).filter((value): value is number => value != null))];
    const technicians = technicianIds.length
      ? await this.prisma.technician.findMany({
          where: { id: { in: technicianIds } },
          select: { id: true, name: true, phone: true },
        })
      : [];
    const technicianById = new Map(technicians.map((technician) => [technician.id, technician]));
    const fixedRules = rules.filter((rule) => !rule.reTriggerOnChange);
    const priorReminders = orders.length && fixedRules.length
      ? await this.prisma.messageReminderRecord.findMany({
        where: {
          accountId: account.id,
          ruleId: { in: fixedRules.map((rule) => rule.id) },
          orderNo: { in: orders.map((order) => order.orderNo) },
          triggerNode: 'ORDER_BEFORE_VISIT',
          status: { not: 'CANCELLED' },
        },
        select: { ruleId: true, orderNo: true, advanceMinutes: true },
      })
      : [];
    const priorKeys = new Set(priorReminders.map((row) => JSON.stringify([row.ruleId, row.orderNo, row.advanceMinutes])));

    for (const rule of rules) {
      if (inQuietHours(rule.quietHours, now)) continue;
      if (!this.ruleSupportsPopup(rule) && !this.ruleSupportsMessageCenter(rule)) continue;
      const advances = this.ruleNumbers(rule.advanceMinutes);
      const types = stringList(rule.orderTypes);
      for (const order of orders) {
        if (!order.scheduledAt) continue;
        if (!types.includes('all') && !types.includes(order.category)) continue;
        const technician = order.technicianId == null ? undefined : technicianById.get(order.technicianId);
        const scheduledFor = order.scheduledAt;
        for (const advanceMinutes of advances) {
          if (priorKeys.has(JSON.stringify([rule.id, order.orderNo, advanceMinutes]))) continue;
          const dueAt = new Date(scheduledFor.getTime() - advanceMinutes * 60_000);
          if (dueAt > now || (advanceMinutes > 0 && scheduledFor <= now)) continue;
          const snapshot = this.orderSnapshot(order, technician?.phone);
          const contextKey = contextFor(order, rule.deduplicate);
          try {
            await this.prisma.messageReminderRecord.create({
              data: {
                ruleId: rule.id,
                accountId: account.id,
                audience,
                orderNo: order.orderNo,
                orderId: order.id,
                triggerNode: rule.triggerNode,
                advanceMinutes,
                scheduledFor,
                dueAt,
                contextKey,
                status: 'PENDING',
                snapshot: json({
                  ...snapshot,
                  templates: rule.templates,
                  buttons: rule.buttons,
                }),
              },
            });
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') continue;
            const lastError = error instanceof Error ? error.message.slice(0, 1000) : '提醒生成失败';
            await this.prisma.messageReminderRecord.create({
              data: {
                ruleId: rule.id,
                accountId: account.id,
                audience,
                orderNo: order.orderNo,
                orderId: order.id,
                triggerNode: rule.triggerNode,
                advanceMinutes,
                scheduledFor,
                dueAt,
                contextKey,
                status: 'FAILED',
                attempts: 1,
                lastError,
                snapshot: json({ ...snapshot, templates: rule.templates, buttons: rule.buttons }),
              },
            }).catch(() => undefined);
          }
        }
      }
    }

    const pendingRows = await this.prisma.messageReminderRecord.findMany({
      where: {
        accountId: account.id,
        audience,
        status: 'PENDING',
        dueAt: { lte: now },
        OR: [
          { triggerNode: 'ORDER_BEFORE_VISIT', scheduledFor: { gt: now } },
          { triggerNode: 'ORDER_BEFORE_VISIT', advanceMinutes: 0, scheduledFor: { gt: appointmentGraceStart } },
          { triggerNode: { not: 'ORDER_BEFORE_VISIT' } },
        ],
        rule: { enabled: true, audience: { in: [audience, 'both'] } },
      },
      include: { rule: true },
      orderBy: [{ dueAt: 'desc' }, { createdAt: 'desc' }],
    });
    const deliverable = pendingRows.filter((row) =>
      row.triggerNode === row.rule.triggerNode && !inQuietHours(row.rule.quietHours, now),
    );
    const centerFailures = await this.syncMessageCenterNotifications(account.id, deliverable);
    const items = deliverable
      .filter((row) => !centerFailures.has(row.id) && this.ruleSupportsPopup(row.rule))
      .slice(0, 20)
      .map((row) => this.pendingView(row, locale));
    return { items, total: items.length };
  }

  async acknowledge(account: MobileAccount, id: string, language = 'zh') {
    const audience = account.kind === 'worker' ? 'technician' : 'user';
    const locale = localeValue(language);
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      const current = await db.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
      const record = await db.messageReminderRecord.findUnique({ where: { id }, include: { rule: true } });
      if (!record || record.accountId !== account.id || record.audience !== audience) {
        throw new NotFoundException('提醒记录不存在');
      }
      const ruleApplies = record.rule.enabled && record.triggerNode === record.rule.triggerNode &&
        (record.rule.audience === audience || record.rule.audience === 'both');
      if (record.status !== 'ACKNOWLEDGED' && (record.status !== 'PENDING' || !ruleApplies)) {
        throw new BadRequestException('该提醒已失效');
      }
      if (record.status !== 'ACKNOWLEDGED') {
        await db.messageReminderRecord.update({
          where: { id },
          data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date() },
        });
      }
      const state = document(current.state);
      const notifications = records(state.notifications);
      const notificationId = `reminder-${record.id}`;
      const snapshot = object(record.snapshot);
      if (this.ruleSupportsMessageCenter(record.rule) && !snapshot.messageCenterDeliveredAt &&
        !notifications.some((entry) => entry.id === notificationId)) {
        notifications.unshift(this.reminderNotification(record));
        await db.messageReminderRecord.update({
          where: { id },
          data: { snapshot: json({ ...snapshot, messageCenterDeliveredAt: new Date().toISOString() }) },
        });
      }
      state.notifications = notifications.slice(0, 60);
      await db.mobileAccount.update({ where: { id: account.id }, data: { state: json(state) } });
      return { success: true, notificationId };
    });
  }

  async workerNotifications(account: MobileAccount) {
    await this.pendingFor(account);
    const current = await this.prisma.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
    return records(document(current.state).notifications);
  }

  async workerUnreadCount(account: MobileAccount): Promise<number> {
    const current = await this.prisma.mobileAccount.findUnique({ where: { id: account.id } });
    return records(document(current?.state).notifications).filter((entry) => entry.read !== true).length;
  }

  async markWorkerNotificationsRead(account: MobileAccount, id?: string) {
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      const current = await db.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
      const state = document(current.state);
      const notifications = records(state.notifications);
      for (const notification of notifications) {
        if (id === 'read-all' || notification.id === id) notification.read = true;
      }
      state.notifications = notifications;
      await db.mobileAccount.update({ where: { id: account.id }, data: { state: json(state) } });
      return { success: true };
    });
  }

  private async retryFailed(accountId: string, rules: MessageReminderRule[]) {
    const retryRules = rules.filter((rule) => rule.retryOnFailure && rule.retryCount > 0);
    if (!retryRules.length) return;
    await Promise.all(retryRules.map((rule) => this.prisma.messageReminderRecord.updateMany({
      where: {
        accountId,
        status: 'FAILED',
        attempts: { lte: rule.retryCount },
        ruleId: rule.id,
      },
      data: { status: 'PENDING', lastError: null },
    })));
  }

  private async voidStaleRecords(account: MobileAccount, now: Date) {
    const open = await this.prisma.messageReminderRecord.findMany({
      where: { accountId: account.id, status: 'PENDING', triggerNode: 'ORDER_BEFORE_VISIT' },
      include: { rule: true },
    });
    if (!open.length) return;
    const orderNos = [...new Set(open.map((entry) => entry.orderNo))];
    const orders = await this.prisma.order.findMany({
      where: { orderNo: { in: orderNos } },
      select: { id: true, orderNo: true, scheduledAt: true, technicianId: true, updatedAt: true, status: true },
    });
    const orderByNo = new Map(orders.map((order) => [order.orderNo, order]));
    const cancelled: string[] = [];
    for (const entry of open) {
      const order = orderByNo.get(entry.orderNo);
      if (order && account.kind === 'worker' && order.technicianId !== account.technicianId) {
        cancelled.push(entry.id);
        continue;
      }
      if (!entry.rule.enabled || !order || ['CANCELLED', 'COMPLETED'].includes(order.status)) {
        if (entry.rule.voidOnCancel || !entry.rule.enabled) cancelled.push(entry.id);
        continue;
      }
      if (entry.rule.reTriggerOnChange && order.scheduledAt) {
        const expected = contextFor({ ...order, scheduledAt: order.scheduledAt } as Pick<Order, 'scheduledAt' | 'technicianId' | 'updatedAt'>, entry.rule.deduplicate);
        const grace = entry.advanceMinutes === 0 ? 5 * 60_000 : 0;
        if (expected !== entry.contextKey || order.scheduledAt.getTime() + grace <= now.getTime()) cancelled.push(entry.id);
      }
    }
    if (cancelled.length) {
      await this.prisma.messageReminderRecord.updateMany({
        where: { id: { in: cancelled }, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
    }
  }

  private pendingView(
    row: MessageReminderRecord & { rule: MessageReminderRule },
    locale: Locale,
  ) {
    const snapshot = object(row.snapshot);
    const rendered = renderTemplate(snapshot.templates, locale, snapshot);
    const snapshotButtons = snapshot.buttons ?? row.rule.buttons;
    return {
      id: row.id,
      ruleId: row.ruleId,
      orderNo: row.orderNo,
      orderId: row.orderId == null ? String(snapshot.orderId ?? '') : String(row.orderId),
      triggerNode: row.triggerNode,
      advanceMinutes: row.advanceMinutes,
      scheduledFor: row.scheduledFor.toISOString(),
      dueAt: row.dueAt.toISOString(),
      title: rendered.title,
      body: rendered.body,
      snapshot,
      maskClosable: row.rule.maskClosable,
      requireConfirm: row.rule.requireConfirm,
      popupStyle: row.rule.popupStyle,
      displayModes: listFromJson(row.rule.displayModes),
      buttons: allowedButtonsFor(row.audience as 'user' | 'technician', snapshotButtons),
    };
  }

  private orderSnapshot(order: Order, technicianPhone?: string): Document {
    const mobile = object(order.mobileData);
    const position = coordinates(object(mobile.serviceLocation));
    return {
      orderId: order.id,
      orderNo: order.orderNo,
      serviceName: order.serviceName,
      category: order.category,
      technicianName: order.technicianName ?? '',
      technicianPhone: technicianPhone ?? '',
      customerName: order.customerName,
      address: order.address,
      phone: order.phone,
      scheduledAt: order.scheduledAt?.toISOString() ?? '',
      coordinates: position,
    };
  }

  private ruleNumbers(value: unknown): number[] {
    return listFromJson(value)
      .filter((entry): entry is number => typeof entry === 'number' && Number.isInteger(entry) && entry >= 0)
      .sort((a, b) => b - a);
  }

  private ruleSupportsPopup(rule: MessageReminderRule): boolean {
    return listFromJson(rule.displayModes).some((mode) => mode === 'popup' || mode === 'in_app');
  }

  private ruleSupportsMessageCenter(rule: MessageReminderRule): boolean {
    return listFromJson(rule.displayModes).includes('message_center');
  }

  private reminderNotification(record: MessageReminderRecord): Document {
    const snapshot = object(record.snapshot);
    const titles: Partial<Record<Locale, string>> = {};
    const bodies: Partial<Record<Locale, string>> = {};
    for (const itemLocale of LOCALES) {
      const rendered = renderTemplate(snapshot.templates, itemLocale, snapshot);
      titles[itemLocale] = rendered.title;
      bodies[itemLocale] = rendered.body;
    }
    return {
      id: `reminder-${record.id}`,
      title: localizedText(titles.zh ?? '', titles),
      body: localizedText(bodies.zh ?? '', bodies),
      createdAt: new Date().toISOString(),
      read: false,
      type: record.orderNo ? 'order' : 'system',
      orderId: record.orderNo || undefined,
      taskId: record.orderId == null ? undefined : String(record.orderId),
      reminderId: record.id,
    };
  }

  private async syncMessageCenterNotifications(
    accountId: string,
    rows: Array<MessageReminderRecord & { rule: MessageReminderRule }>,
  ): Promise<Set<string>> {
    const ids = rows.filter((row) => this.ruleSupportsMessageCenter(row.rule) &&
      !object(row.snapshot).messageCenterDeliveredAt).map((row) => row.id);
    if (!ids.length) return new Set();
    try {
      await this.prisma.$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${accountId} FOR UPDATE`;
        const current = await db.mobileAccount.findUniqueOrThrow({ where: { id: accountId } });
        const pending = await db.messageReminderRecord.findMany({
          where: { id: { in: ids }, accountId, status: 'PENDING', rule: { enabled: true } },
          include: { rule: true },
          orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
        });
        const state = document(current.state);
        const notifications = records(state.notifications);
        const existingIds = new Set(notifications.map((entry) => String(entry.id ?? '')));
        const deliveredAt = new Date().toISOString();
        for (const row of pending) {
          const snapshot = object(row.snapshot);
          if (snapshot.messageCenterDeliveredAt || row.triggerNode !== row.rule.triggerNode ||
            (row.rule.audience !== row.audience && row.rule.audience !== 'both') ||
            !this.ruleSupportsMessageCenter(row.rule)) continue;
          const notification = this.reminderNotification(row);
          const notificationId = String(notification.id);
          if (!existingIds.has(notificationId)) notifications.unshift(notification);
          await db.messageReminderRecord.update({
            where: { id: row.id },
            data: { snapshot: json({ ...snapshot, messageCenterDeliveredAt: deliveredAt }) },
          });
        }
        state.notifications = notifications.slice(0, 60);
        await db.mobileAccount.update({ where: { id: accountId }, data: { state: json(state) } });
      });
      return new Set();
    } catch (error) {
      const lastError = error instanceof Error ? error.message.slice(0, 1000) : '消息中心投递失败';
      await this.prisma.messageReminderRecord.updateMany({
        where: { id: { in: ids }, status: 'PENDING', snapshot: { path: ['messageCenterDeliveredAt'], equals: Prisma.AnyNull } },
        data: { status: 'FAILED', attempts: { increment: 1 }, lastError },
      });
      return new Set(ids);
    }
  }

  private ruleView(rule: MessageReminderRule) {
    return {
      ...rule,
      orderTypes: listFromJson(rule.orderTypes),
      advanceMinutes: this.ruleNumbers(rule.advanceMinutes),
      displayModes: listFromJson(rule.displayModes),
      buttons: listFromJson(rule.buttons),
      templates: normalizeTemplatesForOutput(rule.templates),
      quietHours: quietHourList(rule.quietHours),
      createdAt: rule.createdAt.toISOString(),
      updatedAt: rule.updatedAt.toISOString(),
    };
  }
}
