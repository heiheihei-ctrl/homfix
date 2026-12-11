import type { BadgeTone } from '@/components/ui/badge';
import type { CertStatus, Task, TaskCategory, TaskKind } from '@/types';

export type TaskStage = Task['status'] | 'visit' | 'survey' | 'unable_review' | 'waiting_acceptance';

export function taskStage(task: Pick<Task,
  'status' | 'checkin' | 'kind' | 'taskCategory' |
  'constructionWork' | 'surveyReportSubmitted' | 'quote' | 'unableReview' | 'orderState'
>): TaskStage {
  if (task.unableReview?.status === 'pending') return 'unable_review';
  if (task.status === 'waiting_confirm' &&
      (task.orderState === 'repair_acceptance' || task.orderState === 'acceptance')) {
    return 'waiting_acceptance';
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

export const STATUS_TONE: Record<TaskStage, BadgeTone> = {
  todo: 'sun',
  visit: 'sun',
  doing: 'sky',
  survey: 'sky',
  waiting_confirm: 'sun',
  waiting_payment: 'sun',
  waiting_acceptance: 'sun',
  done: 'brand',
  rejected: 'muted',
  unable: 'danger',
  unable_review: 'sun',
};

export const STATUS_DOT: Record<TaskStage, string> = {
  todo: 'bg-sun-500',
  visit: 'bg-sun-500',
  doing: 'bg-sky-500',
  survey: 'bg-sky-500',
  waiting_confirm: 'bg-sun-500',
  waiting_payment: 'bg-sun-500',
  waiting_acceptance: 'bg-sun-500',
  done: 'bg-brand-500',
  rejected: 'bg-ink-300',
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

export const CATEGORY_TABS: { key: TaskCategory; labelKey: string }[] = [
  { key: 'survey', labelKey: 'tasks.tabSurvey' },
  { key: 'delivery', labelKey: 'tasks.tabDelivery' },
  { key: 'construction', labelKey: 'tasks.tabConstruction' },
];

export const CERT_TONE: Record<CertStatus, BadgeTone> = {
  approved: 'brand',
  pending: 'sun',
  expiring: 'sun',
  rejected: 'danger',
};

/** Tech tasks without an explicit category fall back by kind. */
export function categoryOf(kind: TaskKind, category?: TaskCategory): TaskCategory {
  if (category) return category;
  if (kind === 'survey') return 'survey';
  if (kind === 'delivery') return 'delivery';
  return 'construction';
}
