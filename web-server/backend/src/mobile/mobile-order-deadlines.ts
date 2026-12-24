import { ConflictException } from '@nestjs/common';
import { OrderStatus, type Order, type Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { syncTechnicianStats } from '../technicians/technician-stats';
import { clearArrival } from './mobile-arrival';
import { CANCELLATION_FEE_ID, cancellationSettlement } from './mobile-cancellation';
import { pushOrderNotification } from './mobile-notification';
import { isMembershipCardRedemption, reverseMembershipCardRedemption } from './membership-card-ledger';
import { document, json, money, records, text } from './mobile.utils';

const REVIEW_WINDOW_MS = 15 * 60 * 1000;
export const reviewDeadline = (time = Date.now()) => new Date(time + REVIEW_WINDOW_MS).toISOString();

export function isReviewDue(deadline: unknown, time = Date.now()) {
  return typeof deadline === 'string' && Date.parse(deadline) <= time;
}

export async function reviewUnableOrder(
  transaction: Prisma.TransactionClient,
  order: Order,
  input: { decision: 'approved' | 'rejected'; actor: string; automatic?: boolean },
) {
  const details = document(order.mobileData);
  const task = document(order.taskData);
  const review = document(details.unableReview);
  if (order.status !== OrderStatus.PROCESSING || review.status !== 'pending') {
    if (input.automatic) return order;
    throw new ConflictException('No pending unable-to-repair review.');
  }
  const overdue = isReviewDue(review.dueAt);
  if (input.automatic && !overdue) return order;
  const decision = overdue ? 'approved' : input.decision;
  const actor = overdue ? 'System' : input.actor;
  const now = new Date().toISOString();
  details.unableReview = { ...review, status: decision, reviewedAt: now, reviewedBy: actor };
  let status = order.status as OrderStatus;
  let amount: number | undefined;
  let needsPayment = false;

  if (decision === 'rejected') {
    task.status = 'doing';
  } else {
    const { paid, visitFee } = await cancellationSettlement(transaction, order);
    if (isMembershipCardRedemption(order)) Object.assign(details, await reverseMembershipCardRedemption(transaction, order));
    if (paid > 0) throw new ConflictException('A paid order requires a separate refund review.');
    needsPayment = visitFee > 0;
    amount = money(visitFee);
    details.cancellationFee = amount;
    details.cancellationFeePending = needsPayment;
    details.cancelReason = 'Technician unable to repair';
    details.payments = records(details.payments).map((payment) =>
      ['pending', 'scheduled'].includes(String(payment.status))
        ? { ...payment, status: 'skipped' }
        : payment,
    );
    if (needsPayment) {
      details.payments = [...records(details.payments), {
        id: CANCELLATION_FEE_ID, name: text('Call-out fee'), amount, status: 'pending',
      }];
      details.state = 'pay_first';
    } else {
      status = OrderStatus.CANCELLED;
      details.state = 'cancelled';
      details.cancelledAt = now;
    }
    task.status = 'unable';
    await clearArrival(transaction, order);
  }
  details.logs = [{
    id: randomUUID(), time: now, actor,
    text: text(decision === 'approved' ? 'unable_approved' : 'unable_rejected'), type: 'info',
  }, ...records(details.logs)];
  const updated = await transaction.order.update({
    where: { id: order.id }, data: { status, amount, mobileData: json(details), taskData: json(task) },
  });
  if (status === OrderStatus.CANCELLED && order.technicianId) {
    await syncTechnicianStats(transaction, order.technicianId);
  }
  if (decision === 'approved' && order.customerId) {
    await pushOrderNotification(order.customerId, {
      orderNo: order.orderNo,
      code: needsPayment ? 'unable_visit_fee_due' : 'unable_cancelled',
      title: needsPayment ? 'Call-out fee due' : 'Order cancelled',
      body: needsPayment ? 'The technician could not complete the repair. Pay the call-out fee to finish cancellation.' :
        'The technician could not complete the repair. Your order has been cancelled.',
    }, transaction);
  }
  return updated;
}
