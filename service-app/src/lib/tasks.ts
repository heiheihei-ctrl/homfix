/**
 * Field-work rules for the Homfix service app.
 *
 * Everything here is pure: no React, no i18n, no platform APIs. Functions return
 * status codes / keys so the UI decides wording, and so the rules stay testable
 * with `npm test` (node:test + native TypeScript stripping).
 *
 * Mirrors the prototype's business rules:
 * - required training gates accepting/grab jobs
 * - check-in requires at least one photo taken before work begins
 * - repair quotes separate the visit fee and show a suggested labour range
 * - completion needs after photos (technicians) or design files (designers)
 * - rejecting a job costs credit
 */

export type WorkerRole = 'tech' | 'designer' | 'manager';

export function repairLogDate(now = Date.now()): string {
  // Repair logs follow the service day in UTC+08:00, as on the server.
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export type TaskStatus =
  'todo' | 'doing' | 'waiting_confirm' | 'waiting_payment' | 'done' | 'rejected' | 'unable' | 'cancelled';

export type TaskKind = 'repair' | 'construction' | 'survey' | 'design' | 'delivery';

export type TaskAction =
  | 'accept'
  | 'reject'
  | 'checkin'
  | 'verify'
  | 'detect'
  | 'quote'
  | 'survey'
  | 'design'
  | 'log'
  | 'addition'
  | 'unable'
  | 'complete';

export interface QuoteInput {
  visitFee: number;
  laborFee: number;
  auxFee: number;
  urgentFee: number;
}

export interface EarningsRow {
  laborFee: number;
  settled: boolean;
}

export interface CompletionInput {
  role: WorkerRole;
  kind: TaskKind;
  afterPhotos: number;
  designFiles: number;
  surveyReport: boolean;
}

export type AcceptanceBlock = 'not_pending' | 'training' | null;
export type CheckinGap = 'before_photo';
export type CompletionGap = 'after_photo' | 'design_file' | 'survey_report';

export const REJECT_CREDIT_PENALTY = 2;
export const EXAM_PASS_RATIO = 0.8;
export const MIN_PHOTOS_TO_COMPLETE = 1;

export function isTrainingComplete(courses: { completed: boolean; examPassed: boolean }[]): boolean {
  return courses.every((course) => course.completed && course.examPassed);
}

export function skillMatch(workerSkills: string[], requiredSkills: string[]): boolean {
  if (workerSkills.length === 0 || requiredSkills.length === 0) return false;
  return requiredSkills.some((skill) => workerSkills.includes(skill));
}

export function acceptBlockReason(input: {
  status: TaskStatus;
  trainingComplete: boolean;
}): AcceptanceBlock {
  if (input.status !== 'todo') return 'not_pending';
  if (!input.trainingComplete) return 'training';
  return null;
}

export function checkinGaps(input: {
  beforePhotos: number;
}): CheckinGap[] {
  const gaps: CheckinGap[] = [];
  if (input.beforePhotos < MIN_PHOTOS_TO_COMPLETE) gaps.push('before_photo');
  return gaps;
}

/** Labour + materials + urgency. The call-out fee is waived once the quote is accepted. */
export function quoteRepairFee(quote: QuoteInput): number {
  return Math.max(0, quote.laborFee + quote.auxFee + quote.urgentFee);
}

export function quoteTotal(quote: QuoteInput): number {
  return Math.max(0, quote.visitFee) + quoteRepairFee(quote);
}

export function parseLaborFee(input: string | undefined): number | null {
  if (!input || !/^\d+(?:\.\d{1,2})?$/.test(input)) return null;
  const fee = Number(input);
  return Number.isFinite(fee) ? fee : null;
}

export function quoteLaborRange(price: number) {
  const step = 10 ** (String(Math.trunc(price)).length - 1);
  return {
    min: Math.max(0, Math.round((price - step) * 100) / 100),
    max: Math.round((price + step) * 100) / 100,
  };
}

export function completionGaps(input: CompletionInput): CompletionGap[] {
  if (input.role === 'designer') {
    if (input.kind === 'survey') {
      return input.surveyReport ? [] : ['survey_report'];
    }
    return input.designFiles > 0 ? [] : ['design_file'];
  }

  const gaps: CompletionGap[] = [];
  if (input.afterPhotos < MIN_PHOTOS_TO_COMPLETE) gaps.push('after_photo');
  return gaps;
}

export function earningsSummary(rows: EarningsRow[]): {
  settled: number;
  pending: number;
  total: number;
} {
  const settled = rows
    .filter((row) => row.settled)
    .reduce((total, row) => total + row.laborFee, 0);
  const pending = rows
    .filter((row) => !row.settled)
    .reduce((total, row) => total + row.laborFee, 0);
  return { settled, pending, total: settled + pending };
}

export function creditAfterReject(creditScore: number): number {
  return Math.max(0, creditScore - REJECT_CREDIT_PENALTY);
}

export function scoreExam(
  answers: number[],
  answerKey: number[],
): { correct: number; total: number; ratio: number; passed: boolean } {
  const total = answerKey.length;
  if (total === 0) return { correct: 0, total: 0, ratio: 0, passed: false };

  const correct = answerKey.reduce(
    (count, expected, index) => (answers[index] === expected ? count + 1 : count),
    0,
  );
  const ratio = Math.round((correct / total) * 100) / 100;
  return { correct, total, ratio, passed: ratio >= EXAM_PASS_RATIO };
}

export function nextStatusAfterAction(status: TaskStatus, action: TaskAction): TaskStatus {
  if (action === 'accept') return status === 'todo' ? 'doing' : status;
  if (action === 'reject') return status === 'todo' ? 'rejected' : status;
  if (action === 'unable') return status === 'doing' ? 'unable' : status;
  if (action === 'complete') return status === 'doing' ? 'waiting_confirm' : status;
  return status;
}

/** Actions the worker may take at a given status; drives the detail action bar. */
export function availableActions(input: {
  role: WorkerRole;
  status: TaskStatus;
  kind: TaskKind;
  checkinDone: boolean;
  verified: boolean;
  detected: boolean;
  quoteAccepted: boolean;
  constructionWork?: boolean;
  repairDays?: number;
  rectification?: boolean;
  warrantyRework?: boolean;
  trainingComplete: boolean;
}): TaskAction[] {
  if (input.warrantyRework) {
    if (input.status !== 'doing' || input.role !== 'tech') return [];
    return input.checkinDone ? ['complete'] : ['checkin'];
  }
  if (input.status === 'todo') {
    return input.trainingComplete ? ['accept', 'reject'] : ['reject'];
  }

  if (input.status !== 'doing') return [];

  if (input.kind === 'design') {
    if (input.role !== 'designer') return [];
    return input.checkinDone ? ['design'] : ['design', 'checkin'];
  }
  if (!input.checkinDone) return ['checkin'];
  if (input.rectification) return ['log', 'complete'];
  if (input.constructionWork) {
    return (input.repairDays ?? 1) === 1
      ? ['complete', 'addition']
      : ['log', 'addition', 'complete'];
  }

  // 到场后先完成三重核验（身份 / 工单 / 地址）并确认产品规格与录音授权
  if (input.role === 'tech' && !input.verified) return ['verify', 'unable'];

  if (input.role === 'designer') {
    const actions: TaskAction[] = [];
    if (input.kind === 'survey') actions.push('survey');
    actions.push('complete');
    return actions;
  }

  const actions: TaskAction[] = [];
  if (input.kind === 'repair') {
    // 维修必须先提交标准检测结果，再报价/完工
    if (!input.detected) actions.push('detect');
    else if (!input.quoteAccepted) actions.push('quote');
  }
  actions.push('unable');
  return actions;
}
