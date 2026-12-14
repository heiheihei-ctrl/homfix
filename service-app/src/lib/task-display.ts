import type { BadgeTone } from '@/components/ui/badge';
import type { CertStatus, Task, TaskKind } from '@/types';

export type TaskStage = Task['status'] | 'visit' | 'survey' | 'unable_review' | 'waiting_acceptance' | 'rectification';

const CONSTRUCTION_ORDER_STATES = ['repairing', 'construction', 'repair_acceptance', 'acceptance'];

export function taskStage(task: Pick<Task,
  'status' | 'checkin' | 'kind' | 'taskCategory' |
  'constructionWork' | 'surveyReportSubmitted' | 'quote' | 'unableReview' | 'orderState' | 'archivedSurvey'
>): TaskStage {
  if (task.status === 'cancelled' || task.status === 'rejected') return 'cancelled';
  if (task.archivedSurvey) return 'done';
  if (task.unableReview?.status === 'pending') return 'unable_review';
  const awaitingAcceptance = task.orderState === 'repair_acceptance' || task.orderState === 'acceptance';
  if (awaitingAcceptance && (task.status === 'waiting_confirm' || task.status === 'done')) {
    return 'waiting_acceptance';
  }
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
  if (!task.checkin) return 'visit';
  return task.kind === 'survey' || task.taskCategory === 'survey' ? 'survey' : 'doing';
}

export function taskStatusDisplay(task: Pick<Task, 'orderState' | 'archivedSurvey' | 'warrantyRework'>, stage: TaskStage): TaskStage {
  if (!task.archivedSurvey && !task.warrantyRework && task.orderState === 'rectification' &&
      !['cancelled', 'unable', 'unable_review'].includes(stage)) {
    return stage === 'waiting_confirm' ? 'waiting_acceptance' : 'rectification';
  }
  if (stage === 'waiting_acceptance') return stage;
  if (!task.archivedSurvey && !task.warrantyRework &&
      CONSTRUCTION_ORDER_STATES.includes(task.orderState ?? '') &&
      !['cancelled', 'unable', 'unable_review'].includes(stage)) {
    return 'doing';
  }
  return stage;
}

export const STATUS_TONE: Record<TaskStage, BadgeTone> = {
  todo: 'sun',
  visit: 'sun',
  doing: 'sky',
  rectification: 'sun',
  survey: 'sky',
  waiting_confirm: 'sun',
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
