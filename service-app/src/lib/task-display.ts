import type { BadgeTone } from '@/components/ui/badge';
import type { CertStatus, TaskCategory, TaskKind, TaskStatus } from '@/types';

export const STATUS_TONE: Record<TaskStatus, BadgeTone> = {
  todo: 'sun',
  doing: 'sky',
  waiting_confirm: 'grape',
  done: 'brand',
  rejected: 'muted',
  unable: 'danger',
};

export const STATUS_DOT: Record<TaskStatus, string> = {
  todo: 'bg-sun-500',
  doing: 'bg-sky-500',
  waiting_confirm: 'bg-grape-500',
  done: 'bg-brand-500',
  rejected: 'bg-ink-300',
  unable: 'bg-danger-500',
};

export const KIND_ICON: Record<TaskKind, string> = {
  repair: 'wrench-outline',
  construction: 'hammer-wrench',
  survey: 'clipboard-search-outline',
  design: 'floor-plan',
  delivery: 'truck-delivery-outline',
};

export const CATEGORY_TABS: Array<{ key: TaskCategory; labelKey: string }> = [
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
