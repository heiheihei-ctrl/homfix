import type { LocalizedText, Task, TaskLogType } from '../types';

type TimelineTask = Pick<Task,
  'logs' | 'quote' | 'quoteDraft' | 'quoteConfirmedAutomatically' | 'checkin' | 'orderType' |
  'warrantyRework' | 'additions' | 'payments' | 'acceptanceIssue' |
  'acceptanceRejections' | 'acceptanceRejectedAt'
> & Partial<Pick<Task, 'kind'>>;

type TimelineEntry = { id: string; at: string; type: TaskLogType | 'error'; label: string };
type Translate = (key: string, values?: Record<string, string>) => string;

const ACTIONS = new Set(['reject', 'survey', 'design', 'unable']);
const FAILED = new Set(['reject', 'reject_work', 'work_rejected', 'reject_addition', 'decline_repair', 'cancel',
  'cancel_after_accept', 'unable_rejected']);
const SUCCESS = new Set(['accept', 'accept_work', 'approve_addition', 'unable_approved']);
const CUSTOMER_EVENTS = new Map([
  ['confirm_design', 'designConfirmed'], ['confirm_material', 'materialConfirmed'],
  ['accept_work', 'acceptancePassed'], ['approve_addition', 'additionApproved'],
  ['reject_addition', 'additionRejected'], ['unable_approved', 'unableApproved'],
  ['unable_rejected', 'unableRejected'], ['cancel', 'orderCancelled'],
  ['reject_work', 'acceptanceRejectedGeneric'], ['work_rejected', 'acceptanceRejectedGeneric'],
  ['auto_dispatched', 'assigned'], ['main-material', 'mainMaterialConfirmed'],
]);
export const TASK_HISTORY_DOT = 'bg-ink-400';
const WORK_PAYMENTS = new Set(['service', 'repair', 'first', 'material', 'deposit']);
const actionCode = (text: LocalizedText | string) => typeof text === 'string' ? text : text?.en;

export function visibleTaskPayments(task?: Pick<TimelineTask, 'payments' | 'kind'>) {
  const payments = task?.payments?.filter((payment) => payment.amount > 0) ?? [];
  if (task?.kind !== 'design') return payments;
  return payments.filter((payment) => ['first', 'repair', 'service', 'deposit'].includes(payment.id))
    .sort((a, b) => Date.parse(a.paidAt ?? '') - Date.parse(b.paidAt ?? '')).slice(0, 1);
}

export function taskTimeline(
  task: TimelineTask | undefined,
  t: Translate,
  localize: (text: LocalizedText | string | undefined) => string,
  currency: (value: number) => string,
): TimelineEntry[] {
  if (!task) return [];
  const label = (key: string, values?: Record<string, string>) => t(`timelineEvents.${key}`, values);
  const actionLogs = new Set((task.logs ?? []).map((log) => actionCode(log.text)));
  // 勘测流程中的 quote 只保存草稿，旧工单则直接用 quote 提交报价。
  const surveyQuote = !!task.quoteDraft || actionLogs.has('submit-survey-quote');
  const recordedRejections = new Set([
    ...(task.acceptanceRejections ?? []).map((entry) => Date.parse(entry.submittedAt)),
    ...(task.acceptanceRejectedAt ?? []).map(Date.parse),
  ]);
  const firstRejection = Math.min(...[
    ...recordedRejections,
    Date.parse(task.acceptanceIssue?.submittedAt ?? ''),
    ...(task.logs ?? []).filter((log) => ['reject_work', 'work_rejected'].includes(actionCode(log.text)))
      .map((log) => Date.parse(log.at)),
  ].filter(Number.isFinite));
  const timeline = (task.logs ?? []).filter((log) => {
    const action = actionCode(log.text);
    if (task.kind === 'design' && action === 'confirm_material') return false;
    if (action === 'verify' || action === 'detect') return false;
    if (action === 'quote' && surveyQuote) return false;
    return action !== 'reject_work' && action !== 'work_rejected' ||
      ![...recordedRejections].some((at) => Math.abs(Date.parse(log.at) - at) < 1000);
  }).map((log): TimelineEntry => {
    const action = actionCode(log.text);
    const display = localize(log.text);
    let description = !display || /^[a-z][a-z0-9_-]*$/i.test(display) ? label('unknown') : display;
    if (log.assigned) description = label('assigned');
    else if (log.source === 'management') description = t('taskDetail.managementLog', { event: description });
    else if (action === 'accept') description = label(log.claimed ? 'claimed' : 'accepted');
    else if (action === 'checkin') description = label('checkin');
    else if (action === 'quote' || action === 'submit-survey-quote') description = label('quoteSubmitted');
    else if (action === 'log') description = label('workLog');
    else if (action === 'complete') {
      const awaitingAcceptance = log.awaitingAcceptance ?? (task.orderType === 'repair' && !task.warrantyRework);
      const resubmitted = !task.warrantyRework && Date.parse(log.at) > firstRejection;
      description = label(!awaitingAcceptance ? 'workSubmitted' :
        resubmitted ? 'rectificationSubmitted' : 'awaitingAcceptance');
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
    else if (action && CUSTOMER_EVENTS.has(action)) description = label(CUSTOMER_EVENTS.get(action)!);
    const type = action && FAILED.has(action) ? 'error' : action && SUCCESS.has(action) ? 'success'
      : action === 'unable' ? 'warning' : log.type;
    return { id: log.id, at: log.at, type, label: description };
  });

  if (task.checkin?.at && !actionLogs.has('checkin')) {
    timeline.push({ id: 'checkin', at: task.checkin.at, type: 'info', label: label('checkin') });
  }
  if (task.quote?.submittedAt && !actionLogs.has('submit-survey-quote') && (surveyQuote || !actionLogs.has('quote'))) {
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
      id: `acceptance-rejected-${at}`, at, type: 'error',
      label: reason ? label('acceptanceRejected', { reason }) : label('acceptanceRejectedGeneric'),
    });
  }
  const payments = visibleTaskPayments(task);
  for (const payment of payments) {
    if (!payment.paidAt) continue;
    const kind = payment.id.startsWith('addition-') ? 'additionPaid' : payment.id === 'final'
      ? 'finalPaid' : task.orderType === 'renovation' && payment.name
        ? 'stagePaid' : WORK_PAYMENTS.has(payment.id) && task.orderType !== 'renovation' ? 'workPaid' : 'paymentReceived';
    timeline.push({
      id: `payment-${payment.id}`, at: payment.paidAt, type: 'success',
      label: label(kind, { ...(kind === 'stagePaid' ? { name: localize(payment.name) } : {}), amount: currency(payment.amount) }),
    });
  }
  const cutoff = task.kind === 'design' && payments[0]?.paidAt ? Date.parse(payments[0].paidAt) : Infinity;
  return timeline.filter((entry) => Number.isFinite(Date.parse(entry.at)) &&
    (!Number.isFinite(cutoff) || Date.parse(entry.at) <= cutoff))
    .sort((first, second) => Date.parse(second.at) - Date.parse(first.at));
}
