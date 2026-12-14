import type { LocalizedText, Task, TaskLogType } from '../types';

type TimelineTask = Pick<Task,
  'logs' | 'quote' | 'quoteConfirmedAutomatically' | 'checkin' | 'orderType' |
  'warrantyRework' | 'additions' | 'payments' | 'acceptanceIssue' |
  'acceptanceRejections' | 'acceptanceRejectedAt'
>;

type TimelineEntry = { id: string; at: string; type: TaskLogType; label: string };
type Translate = (key: string, values?: Record<string, string>) => string;

const ACTIONS = new Set(['reject', 'verify', 'detect', 'survey', 'design', 'unable']);
const WORK_PAYMENTS = new Set(['service', 'repair', 'first', 'material', 'deposit']);
const actionCode = (text: LocalizedText | string) => typeof text === 'string' ? text : text?.en;

export function taskTimeline(
  task: TimelineTask | undefined,
  t: Translate,
  localize: (text: LocalizedText | string | undefined) => string,
  currency: (value: number) => string,
): TimelineEntry[] {
  if (!task) return [];
  const label = (key: string, values?: Record<string, string>) => t(`timelineEvents.${key}`, values);
  const actionLogs = new Set((task.logs ?? []).map((log) => actionCode(log.text)));
  const timeline = (task.logs ?? []).map((log): TimelineEntry => {
    const action = actionCode(log.text);
    let description = localize(log.text);
    if (log.assigned) description = label('assigned');
    else if (log.source === 'management') description = t('taskDetail.managementLog', { event: description });
    else if (action === 'accept') description = label(log.claimed ? 'claimed' : 'accepted');
    else if (action === 'checkin') description = label('checkin');
    else if (action === 'quote' || action === 'submit-survey-quote') description = label('quoteSubmitted');
    else if (action === 'log') description = label('workLog');
    else if (action === 'complete') {
      const awaitingAcceptance = log.awaitingAcceptance ?? (task.orderType === 'repair' && !task.warrantyRework);
      description = label(awaitingAcceptance ? 'awaitingAcceptance' : 'workSubmitted');
    } else if (action === 'addition') {
      const addition = (task.additions ?? []).find((entry) => log.additionId
        ? entry.id === log.additionId
        : Math.abs(Date.parse(log.at) - Date.parse(entry.createdAt)) < 1000);
      description = addition
        ? label('additionSubmitted', { name: localize(addition.name), amount: currency(addition.amount) })
        : label('additionSubmittedGeneric');
    } else if (action === 'rework_scheduled') description = t('taskDetail.reworkScheduled');
    else if (action === 'cancel_after_accept') description = t('credit.cancelAccepted');
    else if (action === 'decline_repair') description = t('taskDetail.customerDeclinedRepair');
    else if (action && ACTIONS.has(action)) description = t(`actions.${action}`);
    return { id: log.id, at: log.at, type: log.type, label: description };
  });

  if (task.checkin?.at && !actionLogs.has('checkin')) {
    timeline.push({ id: 'checkin', at: task.checkin.at, type: 'info', label: label('checkin') });
  }
  if (task.quote?.submittedAt && !actionLogs.has('quote') && !actionLogs.has('submit-survey-quote')) {
    timeline.push({ id: 'quote-submitted', at: task.quote.submittedAt, type: 'info', label: label('quoteSubmitted') });
  }
  if (task.quote?.status === 'confirmed' && task.quote.confirmedAt) {
    timeline.push({
      id: 'quote-confirmed', at: task.quote.confirmedAt, type: 'success',
      label: label(task.quoteConfirmedAutomatically ? 'quoteConfirmedAutomatically' : 'quoteConfirmed'),
    });
  }
  const rejections = new Map((task.acceptanceRejections ?? []).map((entry) => [entry.submittedAt, entry.reason]));
  (task.acceptanceRejectedAt ?? []).forEach((at, index) => {
    if (!rejections.has(at)) rejections.set(at, index === 0 ? task.acceptanceIssue?.reason : undefined);
  });
  for (const [at, reason] of rejections) {
    timeline.push({
      id: `acceptance-rejected-${at}`, at, type: 'warning',
      label: reason ? label('acceptanceRejected', { reason }) : label('acceptanceRejectedGeneric'),
    });
  }
  for (const payment of task.payments ?? []) {
    if (!(payment.amount > 0) || !payment.paidAt) continue;
    const kind = payment.id.startsWith('addition-') ? 'additionPaid' : payment.id === 'final'
      ? 'finalPaid' : WORK_PAYMENTS.has(payment.id) ? 'workPaid' : 'paymentReceived';
    timeline.push({
      id: `payment-${payment.id}`, at: payment.paidAt, type: 'success',
      label: label(kind, { amount: currency(payment.amount) }),
    });
  }
  return timeline.filter((entry) => Number.isFinite(Date.parse(entry.at)))
    .sort((first, second) => Date.parse(second.at) - Date.parse(first.at));
}
