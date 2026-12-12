import { OrderStatus, type Order } from '@prisma/client';
import { document, json } from './mobile.utils';

export function applyAfterSalesStatus(order: Order, ticketId: string, ticketStatus: unknown) {
  const mobile = document(order.mobileData);
  const afterSale = document(mobile.afterSale);
  if (afterSale.ticketId !== ticketId || afterSale.status === 'CANCELLED' ||
      (mobile.state !== 'after_sale' && afterSale.status !== 'RESOLVED') ||
      (order.status !== OrderStatus.PROCESSING && order.status !== OrderStatus.COMPLETED)) return null;
  if (ticketStatus !== 'OPEN' && ticketStatus !== 'PROCESSING' && ticketStatus !== 'DONE') return null;

  const closed = ticketStatus === 'DONE';
  const status = closed ? OrderStatus.COMPLETED : OrderStatus.PROCESSING;
  const state = closed ? 'completed' : 'after_sale';
  const resolvedStatus = closed ? 'RESOLVED' : ticketStatus;
  if (order.status === status && mobile.state === state && afterSale.status === resolvedStatus) return null;
  return {
    status,
    mobileData: json({ ...mobile, state, afterSale: { ...afterSale, status: resolvedStatus } }),
  };
}
