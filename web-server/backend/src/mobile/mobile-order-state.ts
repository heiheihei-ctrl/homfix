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
  if (state && state !== 'repair_dispatched' && state !== 'repair_pending') return state;
  return order.status === 'PENDING' || document(order.taskData).status === 'todo'
    ? 'repair_pending'
    : 'repair_dispatched';
}
