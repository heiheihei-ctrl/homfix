import type { Order } from '@prisma/client';
import { document, records } from './mobile.utils';

export function mobileOrderState(order: Pick<Order, 'status' | 'mobileData' | 'taskData'>) {
  if (order.status === 'COMPLETED') return 'completed';

  const details = document(order.mobileData);
  const { state } = details;
  if (order.status === 'CANCELLED') {
    const refund = document(details.refundRequest);
    const refundInProgress =
      refund.status === 'pending' || (refund.status === 'approved' && Number(refund.amount) > 0);
    return state !== 'cancelled' && refundInProgress ? 'refund_pending' : 'cancelled';
  }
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
