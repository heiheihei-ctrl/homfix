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

export async function servicePricing(
  db: CancellationStore,
  order: CancellationOrder,
  serviceId: unknown,
) {
  const id = Number(serviceId);
  const select = { mobileData: true, basePrice: true } as const;
  const items = Number.isSafeInteger(id) && id > 0
    ? [await db.serviceItem.findUnique({ where: { id }, select })]
    : await db.serviceItem.findMany({
        where: { name: order.serviceName, category: order.category }, select, take: 2,
      });
  const item = items.length === 1 ? items[0] : null;
  const details = document(item?.mobileData);
  const localizedSummary = document(document(details.localizedContent).summary);
  const serviceSummary = {
    ...(typeof details.summary === 'string' ? { zh: details.summary } : document(details.summary)),
    ...localizedSummary,
  };
  return {
    serviceSummary,
    configuredVisitFee: configuredAmount(details.defaultVisitFee) ?? 0,
    serviceBasePrice: configuredAmount(Number(item?.basePrice)),
  };
}

export async function defaultVisitFee(db: CancellationStore, order: CancellationOrder, serviceId: unknown) {
  return (await servicePricing(db, order, serviceId)).configuredVisitFee;
}

// The quote retains its original call-out fee for display after the customer accepts a repair.
export function repairVisitFeeWaived(details: Document, task: Document): boolean {
  if (details.type === 'renovation' || details.cancellationFeePending) return false;
  return (
    Boolean(details.repairConfirmedAt) ||
    document(task.quote).status === 'confirmed' ||
    document(details.repairQuote).status === 'confirmed' ||
    document(document(task.surveyArchive).quote).status === 'confirmed'
  );
}

export async function cancellationSettlement(db: CancellationStore, order: CancellationOrder) {
  const details = document(order.mobileData);
  const task = document(order.taskData);
  const paid = money(
    records(details.payments)
      .filter((entry) => entry.status === 'paid' && entry.id !== CANCELLATION_FEE_ID)
      .reduce((sum, entry) => sum + money(entry.amount), 0),
  );
  const quote = document(task.quote);
  if (repairVisitFeeWaived(details, task)) {
    return { paid, visitFee: 0, visitFeeWaived: true };
  }
  if (!document(task.checkin).at && !details.surveyCheckinAt) return { paid, visitFee: 0 };

  const lockedFee =
    details.cancellationFeePending === true || details.cancelledAt
      ? configuredAmount(details.cancellationFee)
      : undefined;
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
