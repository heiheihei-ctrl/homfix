export type AppLocale = 'zh-CN' | 'zh-TW' | 'en' | 'ms';

/**
 * Copy that ships with the record itself (API payloads and the bundled mock
 * seeds). Chinese lives under `zh-CN`; the older seeds use the `zh` alias, which
 * readers treat as Simplified Chinese. Anything missing falls back by locale
 * chain (zh-TW → zh-CN → en), so a partial translation never renders blank.
 */
export interface LocalizedText {
  en: string;
  ms?: string;
  'zh-CN'?: string;
  'zh-TW'?: string;
  /** Legacy alias for zh-CN, kept for the mock seed files. */
  zh?: string;
}

export type WorkerRole = 'tech' | 'designer' | 'manager';

export type TaskStatus =
  'todo' | 'doing' | 'waiting_confirm' | 'waiting_payment' | 'done' | 'rejected' | 'unable' | 'cancelled';

export type TaskKind = 'repair' | 'construction' | 'survey' | 'design' | 'delivery';

export type TaskCategory = 'survey' | 'delivery' | 'construction';

export type OrderType = 'repair' | 'renovation';

export interface WorkerStats {
  todayTasks: number;
  monthCompleted: number;
  monthEarnings: number;
  grabCount: number;
  rejectCount: number;
  avgRating: number;
}

export interface WorkerProfile {
  id: string;
  name: LocalizedText;
  avatarInitial: string;
  nickname?: string;
  avatar?: string;
  email?: string;
  gender?: 'male' | 'female';
  phone: string;
  role: WorkerRole;
  roles: WorkerRole[];
  creditScore: number;
  todayEarnings: number;
  verificationLabel: LocalizedText;
  skills: LocalizedText[];
  centerId: string;
  stats: WorkerStats;
}

export interface CheckinRecord {
  at: string;
  location?: CheckinInput['location'];
  latitude?: number;
  longitude?: number;
  address?: string;
  photoCount: number;
}

export interface WorkPhotos {
  before: string[];
  during: string[];
  after: string[];
  oldPart: string[];
}

export interface AuxMaterial {
  id: string;
  name: LocalizedText;
  qty: string;
  unitPrice: number;
}

export type QuoteStatus = 'waiting_confirm' | 'confirmed' | 'rejected';

export interface TaskQuote {
  visitFee: number;
  laborFee: number;
  auxFee: number;
  urgentFee: number;
  laborMin: number;
  laborMax: number;
  status: QuoteStatus;
  submittedAt: string;
  confirmedAt?: string;
  materials: AuxMaterial[];
}

export type AdditionStatus = 'pending' | 'approved' | 'rejected';

export interface TaskAddition {
  quantity?: number;
  unitPrice?: number;
  id: string;
  name: LocalizedText;
  amount: number;
  reason: LocalizedText;
  skillMatched: boolean;
  requiredSkill?: LocalizedText;
  status: AdditionStatus;
  createdAt: string;
}

export interface SurveyResult {
  orderType: OrderType;
  diagnosis: LocalizedText;
  estimatedPrice: number;
  materials: LocalizedText;
  solution: LocalizedText;
  submittedAt: string;
}

export interface UnableReport {
  reason: LocalizedText;
  photoCount: number;
  reportedAt: string;
}

export type TaskLogType = 'info' | 'success' | 'warning';

export interface TaskLog {
  id: string;
  at: string;
  text: LocalizedText;
  type: TaskLogType;
  source?: 'management';
  assigned?: boolean;
  claimed?: boolean;
  additionId?: string;
  awaitingAcceptance?: boolean;
}

export interface TaskWorksheet {
  no: string;
  orderNo?: string;
  generatedAt: string;
  signedBy?: string;
  signedAt?: string;
  status: 'open' | 'completed';
}

export interface TaskVerification {
  checks: { identity: boolean; order: boolean; address: boolean };
  product: { photos: string[] };
  recording: { consent: boolean; startedAt: string };
  verifiedAt: string;
}

export interface TaskDetection {
  items: string[];
  result: string;
  note: string;
  photos: string[];
  detectedAt: string;
}

export interface CatalogMaterial {
  id: string;
  kind: 'main' | 'aux';
  category: string;
  categoryText?: LocalizedText;
  name: string;
  nameText?: LocalizedText;
  brand?: string;
  model?: string;
  modelText?: LocalizedText;
  supplier?: string;
  unit: string;
  images?: string[];
  unitPrice: number;
}

export type MaterialLine = Omit<CatalogMaterial, 'unitPrice'> & {
  quantity: number;
  unitPrice?: number;
};

export interface RepairLog {
  date: string;
  description: string;
  beforePhotos: string[];
  afterPhotos: string[];
}

export interface Task {
  city?: LocalizedText;
  amount?: number;
  payments?: { id: string; name: LocalizedText; amount: number; paidAt?: string }[];
  unableReview?: { status: 'pending' | 'approved' | 'rejected'; dueAt: string };
  cancellationFeePending?: boolean;
  archivedSurvey?: boolean;
  warrantyRework?: boolean;
  ticketId?: string;
  urgentCalloutFee?: number;
  configuredVisitFee?: number;
  serviceBasePrice?: number;
  serviceSummary?: LocalizedText;
  inspectionItems?: string[];
  quoteRecommendations?: string[];
  acceptedAt?: string;
  acceptanceIssue?: { reason: string; photos: string[]; submittedAt?: string };
  acceptanceRejectedAt?: string[];
  acceptanceRejections?: { submittedAt: string; reason?: string }[];
  orderState?: string;
  constructionWork?: boolean;
  repairDays?: number;
  repairLogs?: RepairLog[];
  materialSelection?: { status: 'pending' | 'confirmed'; items: MaterialLine[] };
  id: string;
  orderId: string;
  kind: TaskKind;
  orderType: OrderType;
  title: LocalizedText;
  customerName: string;
  customerAvatar?: string;
  address: string;
  phone: string;
  scheduledAt: string;
  status: TaskStatus;
  requiredSkills: LocalizedText[];
  taskCategory?: TaskCategory;
  checkin?: CheckinRecord;
  photos: WorkPhotos;
  mainMaterial?: LocalizedText;
  auxMaterials: AuxMaterial[];
  quote?: TaskQuote;
  quoteConfirmedAutomatically?: boolean;
  quoteDraft?: Pick<TaskQuote, 'visitFee' | 'laborFee' | 'urgentFee'> & {
    revision: string;
    repairDays?: number;
    solution: string;
    discount?: number;
  };
  materialDraft?: { id: string; items: MaterialLine[] };
  additions: TaskAddition[];
  surveyResult?: SurveyResult;
  surveyReportSubmitted: boolean;
  designFiles: string[];
  logs: TaskLog[];
  unableReport?: UnableReport;
  completedAt?: string;
  workNote?: LocalizedText;
  worksheet?: TaskWorksheet;
  verification?: TaskVerification;
  detection?: TaskDetection;
}

export interface GrabJobDetail extends GrabJob {
  urgent?: boolean;
  phone?: string;
  notes?: string;
  photos?: string[];
}

export interface GrabJob {
  city?: LocalizedText;
  id: string;
  title: LocalizedText;
  orderType: OrderType;
  customerName: string;
  address: string;
  distanceKm: number | null;
  amount: number;
  requiredSkills: LocalizedText[];
  createdAt: string;
  scheduledAt?: string;
}

export type CourseType = 'required' | 'elective';

export interface CourseChapter {
  title: LocalizedText;
  videoTitle: LocalizedText;
  content: LocalizedText;
  videoUrl?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

export interface Course {
  id: string;
  category?: string;
  name: LocalizedText;
  type: CourseType;
  intro: LocalizedText;
  progress: number;
  /** 已观看的章节下标（0 开始） */
  watchedChapters: number[];
  completed: boolean;
  hasExam: boolean;
  examPassed: boolean;
  chapters: CourseChapter[];
}

export type ExamState = 'not_taken' | 'pending' | 'passed' | 'failed';

export interface LearningExam {
  courseId: string;
  courseName: LocalizedText;
  learnProgress: number;
  learnCompleted?: boolean;
  onlineExam: ExamState;
  offlineExam: ExamState;
  offlineExamDate?: string;
  practicalStage?: string;
  certNumber?: string;
  certStatus: LocalizedText;
}

export interface ExamQuestion {
  id: string;
  prompt: LocalizedText;
  options: LocalizedText[];
  answerIndex: number;
}

export type CertStatus = 'approved' | 'pending' | 'expiring' | 'rejected';

export interface CertRecord {
  id: string;
  kind: 'cidb' | 'other';
  name: LocalizedText;
  number: string;
  validUntil: string;
  status: CertStatus;
  photoCount: number;
}

export interface RealNameAuth {
  status: 'verified' | 'pending' | 'unverified';
  name: string;
  idNumber: string;
  verifiedAt?: string;
  idType: 'mykad' | 'passport';
}

export interface Insurance {
  status: 'uploaded' | 'pending' | 'none';
  provider: string;
  policyNo: string;
  coverage: LocalizedText;
  validUntil: string;
  photoCount: number;
}

export interface EarningRow {
  id: string;
  orderNo: string;
  taskTitle: LocalizedText;
  laborFee: number;
  settled: boolean;
  date: string;
}

export interface Withdrawal {
  id: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'REJECTED';
  requestedAt: string;
}

export interface Rating {
  id: string;
  taskId: string;
  orderNo: string;
  stars: number;
  tags: LocalizedText[];
  comment: LocalizedText;
  customer: string;
  date: string;
}

export interface CertificationCenter {
  id: string;
  name: LocalizedText;
  city: LocalizedText;
  nextSession: string;
}

export interface WorkerSession {
  accessToken: string;
  refreshToken?: string;
  worker: WorkerProfile;
}

export interface CheckinInput {
  taskId: string;
  location?: { latitude: number; longitude: number; accuracy: number };
  photos: string[];
}

export interface QuoteMaterialLine {
  id: string;
  quantity: number;
}

export interface QuoteInput {
  taskId: string;
  visitFee: number;
  laborFee: number;
  urgentFee: number;
  materials: QuoteMaterialLine[];
}

export interface SurveyInput {
  taskId: string;
  orderType: OrderType;
  diagnosis: string;
  estimatedPrice: number;
  materials: string;
  solution: string;
  photos: string[];
}

export interface AdditionInput {
  taskId: string;
  kind: 'service' | 'material';
  catalogId: string;
  quantity: number;
  reason: string;
}

export interface CompletionInput {
  taskId: string;
  photos: string[];
  oldPartPhotos?: string[];
  note?: string;
}

export interface UnableInput {
  taskId: string;
  reason: string;
  photos: string[];
}

export interface MainMaterialInput {
  taskId: string;
  category: string;
  model: string;
  price: number;
}

export interface LogInput {
  taskId: string;
  description: string;
  photos: string[];
  afterPhotos: string[];
}

export interface ExamSubmission {
  courseId: string;
  answers: number[];
}

export interface CertApplication {
  courseId: string;
  centerId: string;
  session: string;
}

export interface CertUploadInput {
  kind: 'cidb' | 'other';
  name: string;
  number: string;
  validUntil: string;
  photos: string[];
}

export interface RealNameSubmission {
  name: string;
  idType: 'mykad' | 'passport';
  idNumber: string;
  photos: string[];
}

export interface InsuranceSubmission {
  provider: string;
  policyNo: string;
  coverage: string;
  validUntil: string;
  photos: string[];
}

export interface PageResult<T> {
  items: T[];
  total: number;
}

export interface ApiErrorBody {
  statusCode: number;
  error?: string;
  message: string | string[];
  path?: string;
  timestamp?: string;
}

export interface WorkboardData {
  worker: WorkerProfile;
  stats: WorkerStats;
  trainingComplete: boolean;
  requiredCourses: Course[];
  grabJobs: GrabJob[];
  todoTasks: Task[];
  unreadNotifications: number;
}

export interface VisitReminderSnapshot { orderId:number; orderNo:string; serviceName:string; category?:string; technicianName:string; technicianPhone:string; customerName:string; address:string; phone:string; scheduledAt:string; coordinates?:{latitude:number;longitude:number}|null; }
export interface VisitReminder { id:string; ruleId:number; orderNo:string; orderId:string; triggerNode:string; advanceMinutes:number; scheduledFor:string; dueAt:string; title:string; body:string; snapshot:VisitReminderSnapshot; maskClosable:boolean; requireConfirm:boolean; popupStyle:string; displayModes:string[]; buttons:string[]; }
export interface VisitReminderList { items:VisitReminder[]; total:number; }
export interface WorkerNotification { id:string; title:LocalizedText|string; body:LocalizedText|string; taskId?:string; orderId?:string; createdAt:string; read:boolean; }
