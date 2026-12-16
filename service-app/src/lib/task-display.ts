import type { BadgeTone } from '@/components/ui/badge';
import type { CertStatus, Task, TaskKind } from '@/types';

export function hideCustomerDetails(task: Pick<Task, 'id' | 'status' | 'orderState' | 'phone'>) {
  return ['todo', 'rejected', 'cancelled', 'unable'].includes(task.status) ||
    task.orderState === 'cancelled' || task.id.startsWith('design-') || task.phone?.includes('*');
}

export type TaskStage = Task['status'] | 'visit' | 'survey' | 'unable_review' | 'waiting_acceptance' | 'waiting_team' | 'rectification';

const CONSTRUCTION_ORDER_STATES = ['repairing', 'construction', 'repair_acceptance', 'acceptance'];

type SurveyContext = Partial<Pick<Task, 'archivedSurvey' | 'orderType' | 'kind' | 'constructionWork' | 'surveyReportSubmitted'>>;

function renovationSurvey(task: SurveyContext) {
  return task.orderType === 'renovation' && !task.constructionWork &&
    (task.kind === 'repair' || task.kind === 'survey');
}

function completedSurvey(task: SurveyContext) {
  return task.archivedSurvey || (renovationSurvey(task) && task.surveyReportSubmitted);
}

type TaskAcceptance = SurveyContext & Pick<Task,
  'orderState' | 'acceptedAt' | 'acceptanceIssue' | 'acceptanceRejections' | 'acceptanceRejectedAt' | 'warrantyRework'
> & Partial<Pick<Task, 'logs'>>;

function acceptanceProgress(task: TaskAcceptance) {
  const reports = task.acceptanceRejections ?? [];
  const rejectedTimes = [
    ...reports.map((report) => report.submittedAt),
    ...(task.acceptanceRejectedAt ?? []),
    task.acceptanceIssue?.submittedAt,
  ];
  let acceptedAt = Date.parse(task.acceptedAt ?? '') || -Infinity;
  let rejectedAt = Math.max(-Infinity, ...rejectedTimes.map((at) => Date.parse(at ?? '')).filter(Number.isFinite));
  for (const log of task.logs ?? []) {
    const action = typeof log.text === 'string' ? log.text : log.text?.en;
    const at = Date.parse(log.at);
    if (!Number.isFinite(at)) continue;
    if (action === 'reject_work' || action === 'work_rejected') rejectedAt = Math.max(rejectedAt, at);
    if (action === 'accept_work') acceptedAt = Math.max(acceptedAt, at);
  }
  const rework = !task.warrantyRework && (task.orderState === 'rectification' || Boolean(task.acceptanceIssue) ||
    reports.length > 0 || rejectedTimes.some(Boolean) || Number.isFinite(rejectedAt));
  const accepted = Number.isFinite(acceptedAt) && acceptedAt > rejectedAt;
  const awaitingAcceptance = task.orderState === 'repair_acceptance' || task.orderState === 'acceptance';
  const rectifying = rework && (task.orderState === 'rectification' || (!accepted && !awaitingAcceptance));
  return { rework, rectifying, awaitingAcceptance, accepted };
}

export function taskStage(task: Pick<Task,
  'status' | 'checkin' | 'kind' | 'taskCategory' |
  'constructionWork' | 'surveyReportSubmitted' | 'quote' | 'unableReview' | 'orderState' | 'archivedSurvey'
> & TaskAcceptance): TaskStage {
  if (task.status === 'cancelled' || task.status === 'rejected') return 'cancelled';
  if (task.status === 'todo') return 'todo';
  if (completedSurvey(task)) return 'done';
  if (task.unableReview?.status === 'pending') return 'unable_review';
  const { rectifying, awaitingAcceptance, accepted } = acceptanceProgress(task);
  if (rectifying) return 'rectification';
  if (awaitingAcceptance) return accepted ? 'waiting_payment' : 'waiting_acceptance';
  if (task.status === 'done' && CONSTRUCTION_ORDER_STATES.includes(task.orderState ?? '')) {
    return 'doing';
  }
  if (task.kind === 'repair' && !task.constructionWork && task.surveyReportSubmitted &&
      ['doing', 'done'].includes(task.status)) {
    return task.quote?.status === 'waiting_confirm'
      ? 'waiting_confirm'
      : 'done';
  }
  if (task.status !== 'doing') return task.status;
  if (task.kind === 'design' && !task.warrantyRework) return 'doing';
  if (!task.checkin) return 'visit';
  return task.kind === 'survey' || task.taskCategory === 'survey' ? 'survey' : 'doing';
}

export function taskStatusDisplay(task: SurveyContext & Pick<Task, 'orderState' | 'warrantyRework'>, stage: TaskStage): TaskStage {
  // The order can be in construction before this particular worker accepts or arrives.
  if (stage === 'todo' || stage === 'visit' || completedSurvey(task)) return stage;
  if (stage === 'waiting_confirm' && task.orderState === 'construction' && task.constructionWork && !task.warrantyRework) {
    return 'waiting_team';
  }
  if (task.orderState === 'rectification' && !task.warrantyRework &&
      !['cancelled', 'unable', 'unable_review'].includes(stage)) return 'rectification';
  if (['rectification', 'waiting_acceptance', 'waiting_payment'].includes(stage)) return stage;
  if (!task.warrantyRework &&
      CONSTRUCTION_ORDER_STATES.includes(task.orderState ?? '') &&
      !['cancelled', 'unable', 'unable_review'].includes(stage)) {
    return 'doing';
  }
  return stage;
}

export function ticketStatusKey(stage: TaskStage) {
  return stage === 'done' ? 'tickets.done' : stage === 'cancelled' ? 'tickets.cancelled' :
    stage === 'waiting_confirm' ? 'tickets.acceptance' : stage === 'visit' ? 'tickets.scheduled' : 'tickets.repairing';
}

export function taskJobProgress(task: TaskAcceptance & Pick<Task, 'status'>, stage: TaskStage) {
  if (task.warrantyRework) {
    const current = stage === 'done' ? 5 : stage === 'waiting_confirm' ? 4 : 3;
    return { warranty: true, current, completed: current === 5, hasRectification: false, reviewFailed: false };
  }
  if (task.kind === 'design' && !task.warrantyRework) {
    const current = stage === 'done' ? 3 : task.status === 'todo' ? 1 : 2;
    return { current, completed: current === 3, hasRectification: false, reviewFailed: false };
  }
  if (renovationSurvey(task) && !task.warrantyRework) {
    const completed = stage === 'done';
    const current = completed ? 4 : task.status === 'todo' ? 1 : stage === 'visit' ? 2 : 3;
    return { survey: true, current, completed, hasRectification: false, reviewFailed: false };
  }
  if (stage === 'done' && completedSurvey(task)) {
    return { current: 5, completed: true, hasRectification: false, reviewFailed: false };
  }
  const { rework, rectifying, awaitingAcceptance, accepted } = acceptanceProgress(task);
  const finish = rework ? 6 : 5;
  const completed = stage === 'done' && !rectifying && !awaitingAcceptance &&
    (task.warrantyRework || !task.orderState || ['completed', 'after_sale'].includes(task.orderState));
  const current = completed || awaitingAcceptance && accepted ? finish
    : rectifying || awaitingAcceptance && rework ? 5
    : awaitingAcceptance || stage === 'waiting_acceptance' || task.warrantyRework && stage === 'waiting_confirm' ? 4
    : task.status === 'todo' ? 1 : stage === 'visit' ? 2 : 3;
  return { current, completed, hasRectification: rework, reviewFailed: rectifying };
}

export const STATUS_TONE: Record<TaskStage, BadgeTone> = {
  todo: 'sun',
  visit: 'sun',
  doing: 'sky',
  rectification: 'sun',
  survey: 'sky',
  waiting_confirm: 'sun',
  waiting_team: 'sun',
  waiting_payment: 'sun',
  waiting_acceptance: 'sun',
  done: 'brand',
  rejected: 'muted',
  cancelled: 'muted',
  unable: 'danger',
  unable_review: 'sun',
};

export const STATUS_DOT: Record<TaskStage, string> = {
  todo: 'bg-sun-500',
  visit: 'bg-sun-500',
  doing: 'bg-sky-500',
  rectification: 'bg-sun-500',
  survey: 'bg-sky-500',
  waiting_confirm: 'bg-sun-500',
  waiting_team: 'bg-sun-500',
  waiting_payment: 'bg-sun-500',
  waiting_acceptance: 'bg-sun-500',
  done: 'bg-brand-500',
  rejected: 'bg-ink-300',
  cancelled: 'bg-ink-300',
  unable: 'bg-danger-500',
  unable_review: 'bg-sun-500',
};

export const KIND_ICON: Record<TaskKind, string> = {
  repair: 'wrench-outline',
  construction: 'hammer-wrench',
  survey: 'clipboard-search-outline',
  design: 'floor-plan',
  delivery: 'truck-delivery-outline',
};

export const CERT_TONE: Record<CertStatus, BadgeTone> = {
  approved: 'brand',
  pending: 'sun',
  expiring: 'sun',
  rejected: 'danger',
};
