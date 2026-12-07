import type { Order } from '@prisma/client';
import { document, records } from './mobile.utils';

export function mobileOrderState(order: Pick<Order, 'status' | 'mobileData' | 'taskData'>) {
  if (order.status === 'COMPLETED') return 'completed';

  const details = document(order.mobileData);
  const { state } = details;
  if (order.status === 'CANCELLED') {
    return state === 'cancelled' ? 'cancelled' : 'refund_pending';
  }
  if (
    state === 'repairing' &&
    records(details.payments).some(
      (entry) => entry.id === 'repair' && entry.status === 'pending' && Number(entry.amount) > 0,
    )
  ) {
    return 'pay_first';
  }
  const task = document(order.taskData);
  if (state === 'construction' && details.type === 'renovation' &&
      (order.status === 'PENDING' || task.phase === 'design') &&
      (details.materialConfirmed !== true || records(details.payments).some((payment) =>
        payment.id === 'material' && ['scheduled', 'pending'].includes(String(payment.status)) &&
        Number(payment.amount) > 0))) {
    return 'material_confirm';
  }
  if (state && state !== 'repair_dispatched' && state !== 'repair_pending') return state;
  return order.status === 'PENDING' || document(order.taskData).status === 'todo'
    ? 'repair_pending'
    : 'repair_dispatched';
}
