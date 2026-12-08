import type { Order } from '@/api/modules';

export function isRenovationConstruction(order: Order): boolean {
  return order.mobileData?.type === 'renovation' && order.taskData?.phase === 'construction';
}

export function canDispatchConstruction(order: Order): boolean {
  return isRenovationConstruction(order) && order.mobileData?.state === 'construction' &&
    (order.status === 'PENDING' || order.status === 'PROCESSING');
}

export function constructionTeam(order: Order) {
  const entries = order.taskData?.constructionAssignments;
  if (!entries || typeof entries !== 'object') return [];
  return Object.values(entries as Record<string, {
    assigneeId: number;
    assigneeName: string;
    status: string;
  }>);
}
