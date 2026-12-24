import { Prisma } from '@prisma/client';
import { json } from '../mobile/mobile.utils';

type ReminderEvent = {
  triggerNode: 'TECH_CREDIT_CHANGE' | 'TECH_COMMISSION_SETTLED' | 'TECH_WITHDRAW_APPROVED';
  id: string;
  occurredAt: Date;
  orderNo?: string;
  details: Record<string, unknown>;
};

export async function recordTechnicianReminder(
  db: Prisma.TransactionClient,
  accountId: string,
  event: ReminderEvent,
) {
  const [rules, order] = await Promise.all([
    db.messageReminderRule.findMany({
      where: { enabled: true, triggerNode: event.triggerNode, audience: { in: ['technician', 'both'] } },
    }),
    event.orderNo ? db.order.findUnique({ where: { orderNo: event.orderNo } }) : null,
  ]);
  const data = rules.flatMap((rule) => {
    const types = Array.isArray(rule.orderTypes) ? rule.orderTypes : [];
    if (types.length && !types.includes('all') && (!order || !types.includes(order.category))) return [];
    return [{
      ruleId: rule.id,
      accountId,
      audience: 'technician',
      orderNo: event.orderNo ?? '',
      orderId: order?.id,
      triggerNode: event.triggerNode,
      advanceMinutes: 0,
      scheduledFor: event.occurredAt,
      dueAt: event.occurredAt,
      contextKey: event.id,
      snapshot: json({
        ...event.details,
        orderNo: event.orderNo,
        orderId: order?.id,
        address: order?.address,
        serviceName: order?.serviceName,
        scheduledAt: event.occurredAt.toISOString(),
        templates: rule.templates,
        buttons: rule.buttons,
      }),
    }];
  });
  if (data.length) await db.messageReminderRecord.createMany({ data, skipDuplicates: true });
}
