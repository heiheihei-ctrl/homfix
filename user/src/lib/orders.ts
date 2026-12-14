import type { BadgeTone } from '@/components/ui/badge';
import type { Order, OrderFilter, OrderState } from '@/types';

export function canRequestOrderAfterSale(
  order: Pick<Order, 'state' | 'warrantyUntil'> | undefined,
  now = Date.now(),
): boolean {
  return order?.state === 'completed' && Date.parse(order.warrantyUntil ?? '') > now;
}

export const ORDER_FILTERS: { key: OrderFilter; labelKey: string }[] = [
  { key: 'all', labelKey: 'orders.tabs.all' },
  { key: 'todo', labelKey: 'orders.tabs.todo' },
  { key: 'confirmation', labelKey: 'orders.tabs.confirmation' },
  { key: 'pay', labelKey: 'orders.tabs.pay' },
  { key: 'service', labelKey: 'orders.tabs.service' },
  { key: 'completed', labelKey: 'orders.tabs.completed' },
  { key: 'cancelled', labelKey: 'orders.tabs.cancelled' },
  { key: 'after_sale', labelKey: 'orders.tabs.afterSale' },
];

export const ORDER_STATE_TONE: Record<OrderState, BadgeTone> = {
  plan_confirm: 'sky',
  pay_first: 'danger',
  design_confirm: 'sky',
  material_confirm: 'sky',
  construction: 'brand',
  acceptance: 'sun',
  completed: 'muted',
  repair_pending: 'sun',
  repair_dispatched: 'sky',
  repair_quote: 'sun',
  repairing: 'brand',
  repair_acceptance: 'sun',
  cancelled: 'muted',
  refund_pending: 'danger',
  after_sale: 'danger',
};

export function orderAwaitsAdditionConfirmation(order: Pick<Order, 'state' | 'additions'>) {
  return (order.state === 'repairing' || order.state === 'construction') &&
    order.additions?.some((addition) => addition.status === 'pending');
}

export function orderAwaitsUnableReview(order: Pick<Order, 'status' | 'unableReview'>) {
  return order.status === 'PROCESSING' && order.unableReview?.status === 'pending';
}

export function orderStatusLabelKey(order: Pick<Order, 'state' | 'status' | 'technician' | 'additions' | 'unableReview'>) {
  if (orderAwaitsUnableReview(order)) return 'orderDetail.unableReviewStatus';
  if (orderAwaitsAdditionConfirmation(order)) return 'orders.tabs.confirmation';
  if (order.state === 'repair_pending') {
    return order.status === 'PROCESSING' || order.technician
      ? 'orders.state.awaitingTechnicianAcceptance'
      : 'orders.state.awaitingDispatch';
  }
  return `orders.state.${order.state}`;
}

const RENOVATION_STAGES = [
  'booking',
  'inspection',
  'quote',
  'contract',
  'design',
  'materials',
  'payment',
  'construction',
  'handover',
  'done',
] as const;

const REPAIR_STAGES = ['booking', 'dispatch', 'quote', 'payment', 'repair', 'done'] as const;

const RENOVATION_STAGE_INDEX: Partial<Record<OrderState, number>> = {
  plan_confirm: 2,
  pay_first: 6,
  design_confirm: 4,
  material_confirm: 5,
  construction: 7,
  acceptance: 8,
  completed: 9,
  after_sale: 9,
};

const REPAIR_STAGE_INDEX: Partial<Record<OrderState, number>> = {
  repair_pending: 0,
  repair_dispatched: 1,
  repair_quote: 2,
  pay_first: 3,
  repairing: 4,
  repair_acceptance: 4,
  completed: 5,
  after_sale: 5,
};

export function orderStageKeys(order: Pick<Order, 'type'>): readonly string[] {
  return order.type === 'renovation' ? RENOVATION_STAGES : REPAIR_STAGES;
}

export function orderAwaitsContractSignature(
  order: Pick<Order, 'state' | 'contractNo' | 'contractSigned' | 'cancellationFeePending'>,
): boolean {
  return order.state === 'pay_first' && !order.cancellationFeePending &&
    Boolean(order.contractNo) && !order.contractSigned;
}

export function orderStageIndex(
  order: Pick<Order, 'type' | 'state' | 'status' | 'unableReview' | 'contractNo' | 'contractSigned' | 'cancellationFeePending'>,
): number {
  if (orderAwaitsUnableReview(order)) return orderStageKeys(order).indexOf('quote');
  if (order.type === 'renovation' && orderAwaitsContractSignature(order)) {
    return RENOVATION_STAGES.indexOf('contract');
  }
  const map = order.type === 'renovation' ? RENOVATION_STAGE_INDEX : REPAIR_STAGE_INDEX;
  return map[order.state] ?? 0;
}

export function needsAttention(state: OrderState): boolean {
  return [
    'design_confirm',
    'pay_first',
    'repair_quote',
    'material_confirm',
    'acceptance',
    'repair_acceptance',
  ].includes(state);
}

export function pendingPaymentAmount(order: Order): number {
  return order.payments
    .filter((payment) => payment.status === 'pending')
    .reduce((total, payment) => total + payment.amount, 0);
}

export function confirmedRepairQuoteAmount(quote: NonNullable<Order['repairQuote']>): number {
  return quote.payable ?? (quote.report ? quote.total : Math.max(0, quote.total - quote.visitFee));
}
