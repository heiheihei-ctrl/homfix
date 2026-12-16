import type { Order } from '@/types';

/** Self-service cancellation ends as soon as the visit or contract starts. */
export function canCancelOrder(order: Order): boolean {
  return (order.status === 'PENDING' || order.status === 'PROCESSING') &&
    (order.state === 'repair_pending' || order.state === 'repair_dispatched') &&
    !order.checkInTime && !order.surveyCheckinAt && !order.acceptedAt && !order.contractSigned &&
    !order.cancellationFeePending && order.unableReview?.status !== 'pending';
}
