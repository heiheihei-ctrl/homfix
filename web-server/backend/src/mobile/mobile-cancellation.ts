import { BadRequestException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { Document, document, money, records } from './mobile.utils';

export const CANCELLATION_FEE_ID = 'cancellation-visit';

type CancellationOrder = Pick<Order, 'mobileData' | 'taskData' | 'serviceName' | 'category'>;
type CancellationStore = Pick<Prisma.TransactionClient, 'serviceItem'>;

function configuredAmount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? money(value)
    : undefined;
}

export async function defaultVisitFee(
  db: CancellationStore,
  order: CancellationOrder,
  serviceId: unknown,
) {
  const id = Number(serviceId);
  if (Number.isSafeInteger(id) && id > 0) {
    const item = await db.serviceItem.findUnique({ where: { id }, select: { mobileData: true } });
    return configuredAmount(document(item?.mobileData).defaultVisitFee) ?? 0;
  }

  const items = await db.serviceItem.findMany({
    where: { name: order.serviceName, category: order.category },
    select: { mobileData: true },
    take: 2,
  });
  return items.length === 1
    ? (configuredAmount(document(items[0].mobileData).defaultVisitFee) ?? 0)
    : 0;
}

export async function cancellationSettlement(db: CancellationStore, order: CancellationOrder) {
  const details = document(order.mobileData);
  const task = document(order.taskData);
  const paid = money(
    records(details.payments)
      .filter((entry) => entry.status === 'paid' && entry.id !== CANCELLATION_FEE_ID)
      .reduce((sum, entry) => sum + money(entry.amount), 0),
  );
  if (!document(task.checkin).at && !details.surveyCheckinAt) return { paid, visitFee: 0 };

  const lockedFee =
    details.cancellationFeePending === true || details.cancelledAt
      ? configuredAmount(details.cancellationFee)
      : undefined;
  const quote = document(task.quote);
  const quotedFee =
    configuredAmount(quote.visitFee) ?? configuredAmount(document(details.repairQuote).visitFee);
  const visitFee = lockedFee ?? quotedFee ?? (await defaultVisitFee(db, order, details.serviceId));
  return { paid, visitFee };
}

export function requestedRefund(payload: Document, paid: number) {
  const raw = payload.refundAmount ?? 0;
  if (
    typeof raw !== 'number' ||
    !Number.isFinite(raw) ||
    raw < 0 ||
    Math.abs(raw * 100 - Math.round(raw * 100)) > 0.000001 ||
    raw > paid
  ) {
    throw new BadRequestException('Refund amount must be between zero and the amount paid.');
  }
  return money(raw);
}
