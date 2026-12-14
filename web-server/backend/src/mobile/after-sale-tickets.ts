import type { ManagementRecord, Order } from '@prisma/client';
import { document, strings, text } from './mobile.utils';

export function activeClaim(details: unknown) {
  const claim = document(document(details).afterSale);
  return ['OPEN', 'PROCESSING'].includes(String(claim.status));
}

// Only expose the customer-facing fields. A later claim must never supply an
// earlier ticket's appointment, evidence, or resolution.
export function ticketClaim(row: ManagementRecord) {
  const data = document(row.data);
  return {
    ticketId: row.id, type: data.issueType, reason: data.issue, photos: strings(data.photos),
    requestedAt: row.createdAt.toISOString(), resolvedAt: data.resolvedAt, cancelledAt: data.cancelledAt,
    status: data.cancelled ? 'CANCELLED' : data.status === 'DONE' ? 'RESOLVED' : data.status,
    decision: data.decision, decisionReason: data.decisionReason, amount: data.amount,
    refundStatus: data.refundStatus, technicianName: data.technicianName, technicianId: data.technicianId,
    appointmentAt: data.appointmentAt, scheduledAt: data.scheduledAt, reworkStatus: data.reworkStatus,
    reworkCheckin: data.reworkCheckin, reworkCompletion: data.reworkCompletion,
  };
}

export function customerTicket(row: ManagementRecord, order: Order) {
  const data = document(row.data);
  const mobile = document(order.mobileData);
  const linked = document(mobile.afterSale).ticketId === row.id;
  if (data.orderNo !== order.orderNo || !order.customerId ||
      (data.customerId ? data.customerId !== order.customerId : !linked && !data.issueType)) return null;
  const claim = ticketClaim(row);
  const closed = claim.status === 'CANCELLED' || claim.status === 'RESOLVED';
  if (!linked && !closed) return null;
  return {
    id: 'ticket-' + row.id, originalOrderId: order.orderNo, afterSale: claim,
    status: closed ? 'COMPLETED' : 'PROCESSING', state: 'after_sale', type: mobile.type ?? 'repair',
    serviceName: text(order.serviceName), serviceId: mobile.serviceId, cover: mobile.cover ?? 'wrench',
    address: order.address, createdAt: claim.requestedAt, scheduledAt: claim.appointmentAt ?? claim.requestedAt,
    warrantyUntil: mobile.warrantyUntil, payments: [], additions: [], logs: [], photos: [], amount: 0,
  };
}
