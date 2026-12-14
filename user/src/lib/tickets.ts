import type { AfterSaleRequest } from '../types';

export function ticketProgress(claim: AfterSaleRequest) {
  if (claim.status === 'CANCELLED') return { label: 'tickets.cancelled', index: 0 };
  if (claim.status === 'RESOLVED' || claim.status === 'CLOSED') return { label: 'tickets.done', index: 4 };
  if (claim.decision === 'REWORK') {
    switch (claim.reworkStatus) {
      case 'COMPLETED': return { label: 'tickets.acceptance', index: 3 };
      case 'IN_PROGRESS': return { label: 'tickets.repairing', index: 2 };
      case 'SCHEDULED': return { label: 'tickets.scheduled', index: 2 };
      default: return { label: 'tickets.booking', index: 1 };
    }
  }
  return { label: claim.status === 'OPEN' ? 'tickets.pending' : 'tickets.review', index: 1 };
}
