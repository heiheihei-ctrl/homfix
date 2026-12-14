import type { Order } from '@prisma/client';
import { chineseDisplayText, document, records } from './mobile.utils';

export function mobileOrderState(order: Pick<Order, 'status' | 'mobileData' | 'taskData'>) {
  const details = document(order.mobileData);
  const { state } = details;
  if (order.status === 'CANCELLED') {
    const refund = document(details.refundRequest);
    const refundInProgress =
      refund.status === 'pending' || (refund.status === 'approved' && Number(refund.amount) > 0);
    return state !== 'cancelled' && refundInProgress ? 'refund_pending' : 'cancelled';
  }
  if (order.status === 'COMPLETED' || ['completed', 'repairing', 'construction'].includes(String(state))) {
    let rejectedAt = Math.max(-Infinity, ...records(details.acceptanceRejections)
      .map((report) => Date.parse(String(report.submittedAt))).filter(Number.isFinite));
    let acceptedAt = Date.parse(String(details.acceptedAt)) || -Infinity;
    for (const log of records(details.logs)) {
      const action = log.code ?? chineseDisplayText(log.text);
      const at = Date.parse(String(log.time ?? log.at));
      if (!Number.isFinite(at)) continue;
      if (action === 'reject_work' || action === 'work_rejected') rejectedAt = Math.max(rejectedAt, at);
      if (action === 'accept_work') acceptedAt = Math.max(acceptedAt, at);
    }
    if (rejectedAt > acceptedAt || (rejectedAt === -Infinity && acceptedAt === -Infinity &&
        records(details.acceptanceRejections).length)) return 'rectification';
  }
  if ((order.status === 'COMPLETED' || state === 'completed') && records(details.payments).some((line) =>
    line.id === 'final' && Number(line.amount) > 0 && ['pending', 'scheduled'].includes(String(line.status)))) {
    return details.type === 'renovation' ? 'acceptance' : 'repair_acceptance';
  }
  if (order.status === 'COMPLETED') return 'completed';
  if (details.cancellationFeePending === true) return 'pay_first';
  const task = document(order.taskData);
  const confirmedQuote = document(task.quote).status === 'confirmed';
  const payments = records(details.payments);
  if (
    (state === 'repairing' || (state === 'repair_quote' && confirmedQuote)) &&
    payments.some(
      (entry) => entry.id === 'repair' && entry.status === 'pending' && Number(entry.amount) > 0,
    )
  ) {
    return 'pay_first';
  }
  if (state === 'repair_quote' && confirmedQuote && details.type !== 'renovation' &&
      (!details.contractNo || details.contractSigned === true) &&
      payments.some((entry) => entry.id === 'repair' && entry.status === 'paid')) {
    return 'repairing';
  }
  if (state === 'construction' && details.type === 'renovation' &&
      (order.status === 'PENDING' || task.phase === 'design') &&
      (details.materialConfirmed !== true || records(details.payments).some((payment) =>
        payment.id === 'material' && ['scheduled', 'pending'].includes(String(payment.status)) &&
        Number(payment.amount) > 0))) {
    return 'material_confirm';
  }
  if ((state === 'construction' || state === 'repairing') && records(details.acceptanceRejections).length) {
    return 'rectification';
  }
  if (state && state !== 'repair_dispatched' && state !== 'repair_pending') return state;
  return order.status === 'PENDING' || document(order.taskData).status === 'todo'
    ? 'repair_pending'
    : 'repair_dispatched';
}
