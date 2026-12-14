import type { OrderLog } from '../types';

const ALIASES = new Map([
  ['reject_work', 'work_rejected'],
  ['approve_quote', 'quote_approved'],
  ['accept', 'worker_accepted'],
  ['checkin', 'worker_arrived'],
  ['construction_checkin', 'worker_arrived'],
  ['quote', 'worker_quote'],
  ['submit-survey-quote', 'worker_quote'],
  ['complete', 'worker_finished'],
  ['addition', 'addition_requested'],
]);
const EVENTS = new Set([
  'worker_accepted', 'worker_arrived', 'worker_quote', 'quote_approved', 'quote_auto_confirmed',
  'repair_paid', 'repair_part_paid', 'addition_requested', 'addition_paid', 'worker_finished',
  'work_rejected', 'final_paid', 'order_paid',
]);
const PAYMENTS = new Set(['repair_paid', 'repair_part_paid', 'addition_paid', 'final_paid', 'order_paid']);

type Translate = (key: string, options: Record<string, string>) => string;
type Localize = (value: OrderLog['text'] | string | undefined) => string;

export function newestOrderLogs(logs: readonly OrderLog[]) {
  return [...logs].sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
}

export function isAcceptanceRejectionLog(log: OrderLog) {
  const action = log.code ?? (typeof log.text === 'string' ? log.text : log.text?.en);
  return action === 'reject_work' || action === 'work_rejected';
}

export function orderTimelineEntry(log: OrderLog, t: Translate, localize: Localize,
  formatMoney: (amount: number) => string) {
  const display = localize(log.text);
  const action = log.code || localize(typeof log.text === 'string' ? log.text : log.text?.en) || display;
  const receipt = log.receiptNo ?? /^Payment received \(([^)]+)\)$/.exec(action)?.[1];
  const code = receipt && !EVENTS.has(action) ? 'payment_received'
    : action === 'approve_quote' && log.actor === 'System' ? 'quote_auto_confirmed'
    : ALIASES.get(action) ?? action;
  let label: string;
  if (PAYMENTS.has(code) && typeof log.amount !== 'number') {
    label = t('orderDetail.logs.payment_received', {});
  } else if (EVENTS.has(code)) {
    const name = localize(log.name);
    const named = name && (code === 'worker_accepted' || code === 'addition_requested');
    label = t(`orderDetail.events.${named ? `${code}_named` : code}`, {
      name, amount: typeof log.amount === 'number' ? formatMoney(log.amount) : '',
    });
  } else if (code === 'payment_received' && receipt) {
    label = t('orderDetail.logs.payment_received_with_receipt', { receipt });
  } else {
    const fallback = !display || /^[a-z][a-z0-9_-]*$/i.test(display)
      ? t('orderDetail.logs.unknown', {}) : display;
    label = t(`orderDetail.logs.${code}`, { defaultValue: fallback });
    if (label === fallback && display && display !== code) {
      label = t(`orderDetail.logs.${display}`, { defaultValue: fallback });
    }
  }
  return { label, dot: 'bg-ink-400' };
}
