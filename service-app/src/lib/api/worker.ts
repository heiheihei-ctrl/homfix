import type { AxiosProgressEvent } from 'axios';

import { api } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import type {
  AdditionInput,
  AuxMaterial,
  CatalogMaterial,
  CertApplication,
  CertRecord,
  CertUploadInput,
  CertificationCenter,
  CheckinInput,
  CompletionInput,
  Course,
  EarningRow,
  ExamQuestion,
  GrabJob,
  GrabJobDetail,
  Insurance,
  InsuranceSubmission,
  LearningExam,
  LogInput,
  MainMaterialInput,
  PageResult,
  QuoteInput,
  Rating,
  RealNameAuth,
  RealNameSubmission,
  SurveyInput,
  Task,
  TaskStatus,
  UnableInput,
  WorkerProfile,
  VisitReminderList,
  WorkerNotification,
  WorkerRole,
  WorkerSession,
  WorkboardData,
  Withdrawal,
} from '@/types';

export interface AdditionCatalogItem {
  id: string;
  name: string;
  detail: string;
  amount: number;
}

export interface TechnicianCredit {
  score: number;
  initial: number;
  maximum: number;
  threshold: number;
  added: number;
  deducted: number;
  entries: {
    id: string;
    at: string;
    event: string;
    name: string;
    delta: number;
    after: number;
    reason?: string;
    orderNo?: string;
  }[];
}

export async function getTechnicianCredit() {
  const { data } = await api.get<TechnicianCredit>('/worker/credit');
  return data;
}

export interface ExamResult {
  correct: number;
  total: number;
  ratio: number;
  passed: boolean;
}

export interface EarningsResult {
  items: EarningRow[];
  total: number;
  settled: number;
  withdrawable: number;
  requested: number;
  withdrawals: Withdrawal[];
}

export interface ManagerOrder {
  managerInvitationPending?: boolean;
  id: number;
  orderNo: string;
  serviceName: string;
  customerName: string;
  customerPhone: string;
  customerAvatar?: string;
  checkinAt?: string;
  serviceIcon?: { imageUrl?: string };
  city: string;
  address: string;
  status: string;
  orderState: string;
  amount: number;
  scheduledAt: string | null;
  notes: string;
  requiredSkills?: string[];
  assignedWorkers?: ManagerCandidate[];
  phase: string;
  taskStatus: string;
  technicianId: number | null;
  technicianName: string | null;
  constructionAssignments: Record<string, { assigneeId: number; assigneeName: string; status: string }>;
  createdAt: string;
}

export interface ManagerCandidate {
  id: number; name: string; skills: string[]; role: string;
  rating: number; orderCount: number;
}

export const workerApi = {
  async managerOrders() {
    const { data } = await api.get<ManagerOrder[]>('/worker/manager-orders');
    return data;
  },
  async managerOrder(id: number) {
    const { data } = await api.get<ManagerOrder>(`/worker/manager-orders/${id}`);
    return data;
  },
  async respondToManagerInvitation(id: number, accepted: boolean) {
    await api.post(`/worker/manager-orders/${id}/respond`, { accepted });
  },
  async managerCandidates(id: number) {
    const { data } = await api.get<ManagerCandidate[]>(`/worker/manager-orders/${id}/candidates`);
    return data;
  },
  async managerAssign(id: number, technicianIds: number[]) {
    const { data } = await api.post(`/worker/manager-orders/${id}/assign`,
      technicianIds.length === 1 ? { technicianId: technicianIds[0] } : { technicianIds });
    return data;
  },
  async managerReassign(id: number, technicianId: number, replacementId: number) {
    const { data } = await api.post(`/worker/manager-orders/${id}/reassign`,
      { technicianId, replacementId, reason: '项目经理调整人员' });
    return data;
  },
  async managerWithdraw(id: number, technicianId: number) {
    const { data } = await api.post(`/worker/manager-orders/${id}/withdraw`, { technicianId });
    return data;
  },
  async sendOtp(phone: string) {
    const { data } = await api.post<{
      success: boolean;
      expiresIn: number;
      testMode?: boolean;
      /** 仅本地/联调环境返回，用于免短信登录 */
      demoCode?: string;
    }>('/auth/otp/send', { phone });
    return data;
  },

  async login(input: { phone: string; code: string }) {
    const { data } = await api.post<WorkerSession>('/auth/worker-login', input);
    return data;
  },

  async session() {
    const { data } = await api.get<WorkerSession>('/auth/worker-session');
    return data;
  },

  async profile(role: WorkerRole) {
    const { data } = await api.get<WorkerProfile>('/worker/profile', { params: { role } });
    return data;
  },

  async updateProfile(
    input: Pick<WorkerProfile, 'nickname' | 'gender' | 'avatar'>,
    role: WorkerRole,
  ) {
    const { data } = await api.patch<Pick<WorkerProfile, 'name' | 'nickname' | 'gender' | 'avatar'>>(
      '/worker/profile', input, { params: { role } },
    );
    return data;
  },

  async workboard(role: WorkerRole) {
    const { data } = await api.get<WorkboardData>('/worker/workboard', { params: { role } });
    return data;
  },

  async tasks(params: { role: WorkerRole; status?: TaskStatus | 'after_sale' }) {
    const { data } = await api.get<PageResult<Task>>('/worker/tasks', { params });
    return data;
  },

  async task(id: string) {
    const { data } = await api.get<Task>(`/worker/tasks/${id}`);
    return data;
  },

  async taskAction(
    input: {
      taskId: string;
      action:
        | 'accept'
        | 'reject'
        | 'cancel_after_accept'
        | 'checkin'
        | 'verify'
        | 'detect'
        | 'quote'
        | 'survey'
        | 'design'
        | 'log'
        | 'addition'
        | 'unable'
        | 'complete'
        | 'main-material'
        | 'select-materials'
        | 'submit-survey-quote';
    } & Record<string, unknown>,
    onUploadProgress?: (event: AxiosProgressEvent) => void,
  ) {
    const { taskId, action, ...payload } = input;
    const { data } = await api.post<Task>(`/worker/tasks/${taskId}/actions`, {
      action,
      payload,
    }, { onUploadProgress });
    return data;
  },

  async additionCatalog(taskId: string, kind: 'service' | 'material') {
    const { data } = await api.get<AdditionCatalogItem[]>(
      `/worker/tasks/${taskId}/addition-catalog`,
      { params: { kind } },
    );
    return data;
  },

  async materialCatalog(taskId: string) {
    const { data } = await api.get<CatalogMaterial[]>(`/worker/tasks/${taskId}/materials`);
    if (!Array.isArray(data)) throw new Error(i18n.t('materialSelection.loadFailed'));
    return data;
  },

  async acceptGrab(jobId: string) {
    const { data } = await api.post<{ task: Task; grabCount: number }>(
      `/worker/grab/${jobId}/accept`,
    );
    return data;
  },

  async declineGrab(jobId: string) {
    const { data } = await api.post<{ creditScore: number }>(`/worker/grab/${jobId}/decline`);
    return data;
  },

  async courses() {
    const { data } = await api.get<PageResult<Course>>('/worker/courses');
    return data;
  },

  async watchChapter(courseId: string, chapterIndex: number) {
    const { data } = await api.post<Course>(`/worker/courses/${courseId}/progress`, {
      chapterIndex,
    });
    return data;
  },

  async learningExams() {
    const { data } = await api.get<LearningExam[]>('/worker/learning-exams');
    return data;
  },

  async examQuestions(courseId: string) {
    const { data } = await api.get<Omit<ExamQuestion, 'answerIndex'>[]>(
      `/worker/exams/${courseId}`,
    );
    return data;
  },

  async submitExam(courseId: string, answers: number[]) {
    const { data } = await api.post<ExamResult>(`/worker/exams/${courseId}/submit`, { answers });
    return data;
  },

  async certCenters() {
    const { data } = await api.get<{
      centers: CertificationCenter[];
      sessions: string[];
      sessionOptions?: { id: string; name: string; examAt: string; centerId: string }[];
    }>('/worker/cert-centers');
    return data;
  },

  async applyCert(input: CertApplication) {
    const { data } = await api.post<{ success: boolean }>('/worker/cert-applications', input);
    return data;
  },

  async certs(role: WorkerRole) {
    const { data } = await api.get<PageResult<CertRecord>>('/worker/certs', { params: { role } });
    if (!Array.isArray(data?.items)) throw new Error(i18n.t('errors.server'));
    return data;
  },

  async uploadCert(input: CertUploadInput) {
    const { data } = await api.post<CertRecord>('/worker/certs', input);
    if (typeof data?.id !== 'string' || !data.id) throw new Error(i18n.t('errors.server'));
    return data;
  },

  async realName(role: WorkerRole) {
    const { data } = await api.get<RealNameAuth>('/worker/real-name', { params: { role } });
    return data;
  },

  async submitRealName(role: WorkerRole, input: RealNameSubmission) {
    const { data } = await api.post<RealNameAuth>('/worker/real-name', { role, ...input });
    return data;
  },

  async insurance(role: WorkerRole) {
    const { data } = await api.get<Insurance>('/worker/insurance', { params: { role } });
    return data;
  },

  async submitInsurance(role: WorkerRole, input: InsuranceSubmission) {
    const { data } = await api.post<Insurance>('/worker/insurance', { role, ...input });
    return data;
  },

  async earnings(role: WorkerRole) {
    const { data } = await api.get<EarningsResult>('/worker/earnings', { params: { role } });
    return data;
  },

  async withdraw(input: { amount: number }) {
    const { data } = await api.post<{ id: string; amount: number; status: string }>(
      '/worker/withdrawals',
      input,
    );
    return data;
  },

  async ratings(role: WorkerRole) {
    const { data } = await api.get<PageResult<Rating>>('/worker/ratings', { params: { role } });
    return data;
  },

  async auxMaterials() {
    const { data } = await api.get<AuxMaterial[]>('/worker/aux-materials');
    return data;
  },

  async grabDetail(id: string, role: WorkerRole) {
    const { data } = await api.get<GrabJobDetail | null>(`/worker/grab/${encodeURIComponent(id)}`, {
      params: { role },
    });
    return data;
  },
  async pendingReminders() { const { data } = await api.get<VisitReminderList>('/worker/reminders/pending'); return data; },
  async acknowledgeReminder(id: string) { const { data } = await api.post(`/worker/reminders/${id}/acknowledge`); return data; },
  async notifications() { const { data } = await api.get<WorkerNotification[]>('/worker/notifications'); return data; },
  async markAllNotificationsRead() { await api.post('/worker/notifications/read-all'); },
  async markNotificationRead(id: string) { await api.post(`/worker/notifications/${id}/read`); },
  async grabJobs(role: WorkerRole) {
    const { data } = await api.get<GrabJob[]>('/worker/grab', { params: { role } });
    return data;
  },
};

export type {
  AdditionInput,
  CheckinInput,
  CompletionInput,
  LogInput,
  MainMaterialInput,
  QuoteInput,
  SurveyInput,
  UnableInput,
};
