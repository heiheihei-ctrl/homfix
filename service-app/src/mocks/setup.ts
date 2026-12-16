import type { AxiosInstance, AxiosRequestConfig } from 'axios';
import MockAdapter from 'axios-mock-adapter';

import {
  acceptBlockReason,
  checkinGaps,
  completionGaps,
  creditAfterReject,
  earningsSummary,
  isTrainingComplete,
  quoteLaborRange,
  quoteNeedsReview,
  quoteRepairFee,
  quoteTotal,
  repairLogDate,
  scoreExam,
  skillMatch,
} from '@/lib/tasks';
import type {
  AdditionInput,
  AuxMaterial,
  CertRecord,
  CompletionInput,
  Course,
  EarningRow,
  ExamQuestion,
  GrabJob,
  Insurance,
  LearningExam,
  LocalizedText,
  LogInput,
  MainMaterialInput,
  PageResult,
  QuoteInput,
  Rating,
  RealNameAuth,
  SurveyInput,
  Task,
  TaskAddition,
  TaskQuote,
  TaskStatus,
  UnableInput,
  WorkerProfile,
  WorkerRole,
  WorkerSession,
  WorkboardData,
} from '@/types';

import coursesData from './data/courses.json';
import credentialsData from './data/credentials.json';
import earningsData from './data/earnings.json';
import examsData from './data/exams.json';
import grabJobsData from './data/grab-jobs.json';
import tasksData from './data/tasks.json';
import workersData from './data/workers.json';
import { mockEmailChange } from './email-change';
import { mockPhoneChange } from './phone-change';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const nowIso = () => new Date().toISOString();
const text = (en: string, ms: string, zh: string): LocalizedText => ({ en, ms, 'zh-CN': zh });
const parse = <T>(data: unknown): T =>
  typeof data === 'string' ? (JSON.parse(data) as T) : (data as T);
const segments = (config: AxiosRequestConfig): string[] =>
  (config.url ?? '').split('?')[0].split('/').filter(Boolean);
const roleOf = (value: unknown): WorkerRole => (value === 'designer' ? 'designer' : 'tech');
const param = (config: AxiosRequestConfig, key: string): unknown =>
  (config.params as Record<string, unknown> | undefined)?.[key];

/* ------------------------------------------------------------------ state */

const workers = clone(workersData) as unknown as Record<WorkerRole, WorkerProfile>;
let tasks = clone(tasksData) as unknown as Array<Task & { role: WorkerRole }>;
let courses = clone(coursesData) as unknown as Course[];
let learningExams = clone(credentialsData.learningExams) as unknown as LearningExam[];
let grabJobs = clone(grabJobsData) as unknown as Record<WorkerRole, GrabJob[]>;
const credentials = clone(credentialsData) as unknown as {
  realName: Record<WorkerRole, RealNameAuth>;
  insurance: Record<WorkerRole, Insurance>;
  certs: Record<WorkerRole, CertRecord[]>;
  verifiedSkills: Record<WorkerRole, LocalizedText[]>;
  certCenters: Array<{ id: string; name: LocalizedText; city: LocalizedText; nextSession: string }>;
  certSessions: string[];
};
const earnings = clone(earningsData.earnings) as unknown as Record<WorkerRole, EarningRow[]>;
const ratings = clone(earningsData.ratings) as unknown as Record<WorkerRole, Rating[]>;
const auxiliaryCatalog = clone(earningsData.auxMaterialOptions) as unknown as Array<{
  id: string;
  name: LocalizedText;
  price: number;
}>;
const examBank = clone(examsData) as unknown as Record<
  string,
  Array<ExamQuestion & { answerIndex: number }>
>;

const requiredCourses = () => courses.filter((course) => course.type === 'required');
const trainingComplete = () => isTrainingComplete(requiredCourses());

function pushLog(task: Task, en: string, ms: string, zh: string, type = 'info') {
  task.logs.unshift({ id: `log-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, at: nowIso(), text: text(en, ms, zh), type: type as Task['logs'][number]['type'] });
}

function fail(statusCode: number, code: string, message: string) {
  return [statusCode, { statusCode, code, message }] as [number, { statusCode: number; code: string; message: string }];
}

function materialLineQty(quantity: number): string {
  return `${quantity} ${quantity === 1 ? 'pc' : 'pcs'}`;
}

function buildQuoteMaterials(lines: Array<{ id: string; quantity: number }>): AuxMaterial[] {
  return lines
    .map((line) => {
      const item = auxiliaryCatalog.find((entry) => entry.id === line.id);
      if (!item) return null;
      return {
        id: item.id,
        name: item.name,
        qty: materialLineQty(line.quantity),
        unitPrice: item.price,
        quantity: line.quantity,
      };
    })
    .filter((entry): entry is AuxMaterial & { quantity: number } => Boolean(entry));
}

function auxFeeOf(materials: AuxMaterial[]): number {
  return materials.reduce((total, item) => {
    const quantity = Number(item.qty.split(' ')[0]) || 0;
    return total + quantity * item.unitPrice;
  }, 0);
}

/* --------------------------------------------------------------- handlers */

function workboardFor(role: WorkerRole): WorkboardData {
  const worker = workers[role];
  return {
    worker,
    stats: worker.stats,
    trainingComplete: trainingComplete(),
    requiredCourses: requiredCourses(),
    grabJobs: grabJobs[role],
    todoTasks: tasks
      .filter((task) => task.role === role && (task.status === 'todo' || task.status === 'doing'))
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
    unreadNotifications: 0,
  };
}

function tasksFor(role: WorkerRole, status?: TaskStatus | 'after_sale') {
  const filtered = tasks
    .filter((task) => task.role === role)
    .filter((task) => {
      if (status === 'after_sale') return task.warrantyRework;
      if (status === 'cancelled') {
        return !task.warrantyRework && (task.status === 'cancelled' || task.status === 'rejected');
      }
      return !status || task.status === status;
    })
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  return { items: filtered, total: filtered.length } satisfies PageResult<Task>;
}

export function setupMocks(api: AxiosInstance) {
  const arrivalUpdates = new Map<string, { at: number; latitude: number; longitude: number }>();
  const mock = new MockAdapter(api, { delayResponse: 260, onNoMatch: 'throwException' });
  let signedInRole: WorkerRole = 'tech';
  mockPhoneChange(mock, (phone) => { workers[signedInRole].phone = phone; });
  mockEmailChange(mock, () => workers[signedInRole].email, (email) => { workers[signedInRole].email = email; });
  mock.onPost('/auth/account-recovery').reply(({ data }) => {
    const { email } = parse<{ email: string }>(data);
    return [201, { email: email.trim().toLowerCase() }];
  });

  /* auth */
  mock.onPost('/auth/otp/send').reply((config) => {
    const body = parse<{ phone?: string }>(config.data);
    if (!body.phone || body.phone.replace(/\D/g, '').length < 9) {
      return fail(400, 'invalid_phone', 'Enter a valid phone number.');
    }
    return [200, { success: true, expiresIn: 60 }];
  });

  mock.onPost('/auth/worker-login').reply((config) => {
    const body = parse<{ phone?: string; code?: string }>(config.data);
    if (!body.phone || body.phone.replace(/\D/g, '').length < 9) {
      return fail(400, 'invalid_phone', 'Enter a valid phone number.');
    }
    if (body.code !== '123456') {
      return fail(400, 'invalid_code', 'Invalid code. Use 123456 in demo mode.');
    }
    signedInRole = Object.values(workers).find((worker) => worker.phone === body.phone)?.role
      ?? (body.phone.replace(/\D/g, '').endsWith('88005') ? 'designer' : 'tech');
    return [
      200,
      {
        accessToken: `mock-worker-jwt-${Date.now()}`,
        refreshToken: `mock-worker-refresh-${Date.now()}`,
        worker: workers[signedInRole],
      } satisfies WorkerSession,
    ];
  });

  mock.onGet('/auth/worker-session').reply(() => {
    const worker = workers[signedInRole];
    return [
      200,
      {
        accessToken: 'mock-worker-jwt-restored',
        worker,
      } satisfies WorkerSession,
    ];
  });

  mock.onGet('/worker/dispatch-notifications').reply(200, []);
  mock.onPost('/worker/dispatch-location').reply(200, { saved: true });

  const payoutAccounts = new Map<string, { bank: string; last4: string }>();
  mock.onGet('/worker/payout-account').reply(() => [
    200, payoutAccounts.get(workers[signedInRole].id) ?? null,
  ]);
  mock.onPut('/worker/payout-account').reply((config) => {
    const body = parse<{ bank?: string; number?: string }>(config.data);
    const bank = body.bank?.trim();
    const number = body.number?.replace(/[\s-]/g, '');
    if (!bank || !number || !/^\d{8,34}$/.test(number)) {
      return fail(400, 'worker_bank_invalid', 'Enter a bank name and a bank card number of 8 to 34 digits.');
    }
    const summary = { bank, last4: number.slice(-4) };
    payoutAccounts.set(workers[signedInRole].id, summary);
    return [200, summary];
  });

  /* profile + workboard */
  mock.onGet('/worker/profile').reply((config) => [200, workers[roleOf(param(config, 'role'))]]);
  mock.onGet('/worker/credit').reply((config) => [200, {
    score: workers[roleOf(param(config, 'role'))].creditScore,
    initial: 100, maximum: 120, threshold: 60, added: 0, deducted: 0, entries: [],
  }]);
  mock.onPatch('/worker/profile').reply((config) => {
    const worker = workers[roleOf(param(config, 'role'))];
    Object.assign(worker, parse<Pick<WorkerProfile, 'nickname' | 'gender' | 'avatar'>>(config.data));
    return [200, worker];
  });

  mock.onGet('/worker/workboard').reply((config) => [200, workboardFor(roleOf(param(config, 'role')))]);

  /* tasks */
  mock.onGet('/worker/tasks').reply((config) => {
    const role = roleOf(param(config, 'role'));
    const status = param(config, 'status') as TaskStatus | 'after_sale' | undefined;
    return [200, tasksFor(role, status)];
  });

  mock.onGet(/\/worker\/tasks\/[^/]+$/).reply((config) => {
    const id = segments(config)[2];
    const task = tasks.find((entry) => entry.id === id);
    return task ? [200, task] : fail(404, 'not_found', 'Task not found.');
  });

  const additions = {
    material: { id: 'material-pipe-tape', name: 'Thread seal tape', detail: 'Plumbing · 1 roll', amount: 2.5 },
    service: { id: '1', name: 'Leak repair', detail: 'PLUMBING', amount: 80 },
  };

  mock.onGet(/\/worker\/tasks\/[^/]+\/addition-catalog$/).reply((config) => {
    const task = tasks.find((entry) => entry.id === segments(config)[2]);
    if (!task) return fail(404, 'not_found', 'Task not found.');
    return [200, [param(config, 'kind') === 'material' ? additions.material : additions.service]];
  });

  mock.onPost(/\/worker\/tasks\/[^/]+\/arrival$/).reply((config) => {
    const id = segments(config)[2];
    const task = tasks.find((entry) => entry.id === id);
    if (!task) return fail(404, 'not_found', 'Task not found.');
    const body = parse<{ sharing?: boolean; latitude?: number; longitude?: number }>(config.data);
    if (body.sharing === false) {
      arrivalUpdates.delete(id);
      return [200, { sharing: false }];
    }
    if (task.status !== 'doing' || task.checkin) {
      return fail(409, 'not_pending', 'Arrival sharing is unavailable.');
    }
    const { latitude, longitude } = body;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return fail(400, 'checkin_location', 'Valid coordinates are required.');
    }
    arrivalUpdates.set(id, { at: Date.now(), latitude, longitude });
    return [200, { sharing: true }];
  });

  mock.onPost(/\/worker\/tasks\/[^/]+\/actions$/).reply((config) => {
    const id = segments(config)[2];
    const task = tasks.find((entry) => entry.id === id);
    if (!task) return fail(404, 'not_found', 'Task not found.');

    const body = parse<{ action: string; payload?: Record<string, unknown> }>(config.data);
    const payload = body.payload ?? {};
    const worker = workers[task.role];
    const requiredSkills = task.requiredSkills.map((skill) => skill.en);

    switch (body.action) {
      case 'accept': {
        if (!payoutAccounts.has(workers[signedInRole].id)) {
          return fail(409, 'worker_bank_required', 'Add bank details before accepting a job.');
        }
        if (credentials.realName[signedInRole].status !== 'verified') {
          return fail(409, 'worker_realname_required', 'Complete identity verification before accepting a job.');
        }
        const block = acceptBlockReason({
          status: task.status,
          trainingComplete: task.kind === 'design' || task.role === 'designer' || trainingComplete(),
        });
        if (block === 'training') {
          return fail(409, 'training_required', 'Required training is incomplete.');
        }
        if (block === 'not_pending') return fail(409, 'not_pending', 'Task is not pending.');
        task.status = 'doing';
        pushLog(task, 'Job accepted. Head to the site within the agreed slot.', 'Tugasan diterima. Pergi ke lokasi dalam slot yang dipersetujui.', '已接单，请在约定时段内上门。', 'success');
        return [200, task];
      }

      case 'reject': {
        if (task.status !== 'todo') return fail(409, 'not_pending', 'Task is not pending.');
        task.status = 'rejected';
        worker.creditScore = creditAfterReject(worker.creditScore);
        worker.stats.rejectCount += 1;
        pushLog(task, 'Job declined. Credit score reduced.', 'Tugasan ditolak. Skor kredit dikurangkan.', '已拒单，信用分已扣除。', 'warning');
        return [200, task];
      }

      case 'checkin': {
        const photos = (payload.photos as string[] | undefined) ?? [];
        const gaps = checkinGaps({ beforePhotos: photos.length });
        if (gaps.includes('before_photo')) return fail(400, 'checkin_photo', 'Before photo required.');
        if (task.status !== 'doing') return fail(409, 'not_pending', 'Task is not in progress.');

        task.checkin = {
          at: nowIso(),
          photoCount: photos.length,
        };
        arrivalUpdates.delete(id);
        task.photos.before = [...task.photos.before, ...photos];
        pushLog(task, 'Checked in with before photos.', 'Daftar masuk dengan foto sebelum.', '已上门打卡，上门前照片已记录。', 'success');
        return [200, task];
      }

      case 'quote': {
        const input = payload as unknown as QuoteInput;
        if (typeof input.laborFee !== 'number') {
          return fail(400, 'invalid_quote', 'Quote amounts are required.');
        }
        if (input.laborFee <= 0) return fail(400, 'labor_too_low', 'Labour must be above zero.');
        if (!task.checkin) return fail(409, 'checkin_location', 'Check in before quoting.');

        const materials = buildQuoteMaterials(input.materials ?? []);
        const auxFee = auxFeeOf(materials);
        const base = {
          visitFee: task.configuredVisitFee ?? 0,
          laborFee: input.laborFee,
          auxFee,
          urgentFee: task.urgentCalloutFee ?? task.quote?.urgentFee ?? task.quoteDraft?.urgentFee ?? 0,
        };
        const price = task.serviceBasePrice ?? task.amount ?? 0;
        const range = quoteLaborRange(price);
        const quote: TaskQuote = {
          ...base,
          laborMin: range.min,
          laborMax: range.max,
          status: 'waiting_confirm',
          submittedAt: nowIso(),
          materials,
        };
        task.quote = quote;
        task.auxMaterials = materials;
        const needsReview = quoteNeedsReview(quote.laborFee, price);
        pushLog(
          task,
          needsReview
            ? `Quote submitted for review (labour outside RM ${quote.laborMin}–${quote.laborMax}).`
            : 'Quote submitted. Waiting for the customer to approve.',
          needsReview
            ? `Sebut harga dihantar untuk semakan (upah di luar RM ${quote.laborMin}–${quote.laborMax}).`
            : 'Sebut harga dihantar. Menunggu kelulusan pelanggan.',
          needsReview
            ? `报价已提交待审核（手工费超出 RM ${quote.laborMin}–${quote.laborMax} 区间）。`
            : '报价已提交，等待用户确认。',
          'warning',
        );
        return [200, task];
      }

      case 'survey': {
        const input = payload as unknown as SurveyInput;
        if (!input.diagnosis || !input.materials || !input.estimatedPrice) {
          return fail(400, 'survey_required', 'Complete the inspection report.');
        }
        task.surveyResult = {
          orderType: input.orderType === 'renovation' ? 'renovation' : 'repair',
          diagnosis: text(input.diagnosis, input.diagnosis, input.diagnosis),
          estimatedPrice: input.estimatedPrice,
          materials: text(input.materials, input.materials, input.materials),
          solution: text(input.solution ?? '', input.solution ?? '', input.solution ?? ''),
          submittedAt: nowIso(),
        };
        task.surveyReportSubmitted = true;
        task.photos.before = [...task.photos.before, ...(input.photos ?? [])];
        pushLog(task, 'Inspection report submitted.', 'Laporan pemeriksaan dihantar.', '勘测报告已提交。', 'success');
        return [200, task];
      }

      case 'design': {
        const files = (payload.files as string[] | undefined) ?? [];
        if (files.length === 0) return fail(400, 'complete_design', 'Attach at least one file.');
        task.designFiles = [...task.designFiles, ...files];
        pushLog(task, 'Design files uploaded.', 'Fail reka bentuk dimuat naik.', '设计图纸已上传。', 'success');
        return [200, task];
      }

      case 'log': {
        const input = payload as unknown as LogInput;
        const description = input.description?.trim();
        if (!description || !input.photos?.length || !input.afterPhotos?.length) {
          return fail(400, 'log_required', 'Describe the work and attach before and after photos.');
        }
        const date = repairLogDate();
        task.repairLogs = [
          ...(task.repairLogs ?? []).filter((log) => log.date !== date),
          { date, description, beforePhotos: input.photos, afterPhotos: input.afterPhotos },
        ];
        task.photos.during = [...new Set([...task.photos.during, ...input.photos])];
        pushLog(task, 'log', 'log', 'log', 'info');
        return [200, task];
      }

      case 'addition': {
        const input = payload as unknown as AdditionInput;
        const item = additions[input.kind];
        if (!item || item.id !== input.catalogId || !Number.isInteger(input.quantity) ||
            input.quantity < 1 || input.quantity > 100 || !input.reason) {
          return fail(400, 'addition_required', 'Additional work details are incomplete.');
        }
        const matched = skillMatch(
          worker.skills.map((skill) => skill.en),
          requiredSkills,
        );
        const addition: TaskAddition = {
          id: `add-${Date.now()}`,
          name: text(item.name, item.name, item.name),
          amount: item.amount * input.quantity,
          reason: text(input.reason, input.reason, input.reason),
          skillMatched: matched,
          requiredSkill: task.requiredSkills[0],
          status: 'pending',
          createdAt: nowIso(),
        };
        task.additions.unshift(addition);
        pushLog(
          task,
          matched
            ? `Additional work raised: ${item.name}.`
            : `Additional work "${item.name}" needs another trade and was handed over.`,
          matched
            ? `Kerja tambahan dilaporkan: ${item.name}.`
            : `Kerja tambahan "${item.name}" memerlukan bidang lain dan diserahkan.`,
          matched ? `已发起增项：${item.name}。` : `增项“${item.name}”需其他工种技能，已转交其他技师处理。`,
          'warning',
        );
        return [200, task];
      }

      case 'unable': {
        const input = payload as unknown as UnableInput;
        if (!input.reason) return fail(400, 'unable_required', 'Reason required.');
        task.unableReport = {
          reason: text(input.reason, input.reason, input.reason),
          photoCount: (input.photos ?? []).length,
          reportedAt: nowIso(),
        };
        task.status = 'unable';
        pushLog(task, 'Reported as unrepairable. Operations will review.', 'Dilaporkan tidak dapat dibaiki. Operasi akan menyemak.', '已提报无法维修，等待业务中心审核。', 'warning');
        return [200, task];
      }

      case 'complete': {
        const input = payload as unknown as CompletionInput;
        const gaps = completionGaps({
          role: task.role,
          kind: task.kind,
          afterPhotos: (input.photos ?? []).length,
          designFiles: task.designFiles.length,
          surveyReport: task.surveyReportSubmitted,
        });
        if (gaps.length > 0) {
          const code =
            gaps[0] === 'after_photo'
              ? 'complete_after_photo'
              : gaps[0] === 'design_file'
                ? 'complete_design'
                : 'complete_survey';
          return fail(400, code, 'Completion requirements are not met.');
        }
        task.photos.after = [...task.photos.after, ...(input.photos ?? [])];
        task.photos.oldPart = [...task.photos.oldPart, ...(input.oldPartPhotos ?? [])];
        task.workNote = input.note ? text(input.note, input.note, input.note) : task.workNote;
        task.status = 'waiting_confirm';
        task.completedAt = nowIso();
        pushLog(task, 'Completion requested. Waiting for customer acceptance.', 'Penyiapan dimohon. Menunggu penerimaan pelanggan.', '完工申请已提交，等待用户验收。', 'success');
        return [200, task];
      }

      case 'main-material': {
        const input = payload as unknown as MainMaterialInput;
        if (!input.category || !input.model || !input.price) {
          return fail(400, 'material_required', 'Main material details are incomplete.');
        }
        task.mainMaterial = text(
          `${input.model} (RM ${input.price})`,
          `${input.model} (RM ${input.price})`,
          `${input.model}（RM ${input.price}）`,
        );
        pushLog(task, `Main material recommended: ${input.model}.`, `Bahan utama dicadangkan: ${input.model}.`, `已推选主材：${input.model}。`, 'success');
        return [200, task];
      }

      default:
        return fail(400, 'unknown_action', 'Unknown action.');
    }
  });

  /* grab board */
  mock.onGet('/worker/grab').reply((config) => [200, grabJobs[roleOf(param(config, 'role'))]]);
  mock.onGet(/^\/worker\/grab\/[^/]+$/).reply((config) => {
    const id = config.url?.split('/').pop();
    return [200, grabJobs[roleOf(param(config, 'role'))].find((job) => job.id === id) ?? null];
  });

  mock.onPost(/\/worker\/grab\/[^/]+\/accept$/).reply((config) => {
    const id = segments(config)[2];
    const role: WorkerRole = grabJobs.tech.some((job) => job.id === id) ? 'tech' : 'designer';
    const job = grabJobs[role].find((entry) => entry.id === id);
    if (!job) return fail(404, 'not_found', 'Job not found.');

    if (!payoutAccounts.has(workers[signedInRole].id)) {
      return fail(409, 'worker_bank_required', 'Add bank details before accepting a job.');
    }
    if (credentials.realName[signedInRole].status !== 'verified') {
      return fail(409, 'worker_realname_required', 'Complete identity verification before accepting a job.');
    }
    const worker = workers[role];
    const matched = skillMatch(
      worker.skills.map((skill) => skill.en),
      job.requiredSkills.map((skill) => skill.en),
    );
    if (!matched) return fail(409, 'grab_skill_mismatch', 'Skills do not match.');
    if (!trainingComplete()) {
      return fail(409, 'training_required', 'Required training is incomplete.');
    }

    const task: Task & { role: WorkerRole } = {
      id: `T${Date.now().toString().slice(-4)}`,
      role,
      orderId: `ORD-2026-${2000 + Math.floor(Math.random() * 700)}`,
      kind: role === 'designer' ? 'design' : 'repair',
      orderType: job.orderType,
      title: job.title,
      customerName: job.customerName,
      address: job.address,
      phone: '+60120000000',
      scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'doing',
      requiredSkills: job.requiredSkills,
      taskCategory: role === 'designer' ? undefined : 'construction',
      photos: { before: [], during: [], after: [], oldPart: [] },
      auxMaterials: [],
      additions: [],
      surveyReportSubmitted: false,
      designFiles: [],
      logs: [
        {
          id: `job-${Date.now()}`,
          at: nowIso(),
          text: text('Job grabbed from the board.', 'Tugasan direbut dari papan.', '已从抢单广场抢单成功。'),
          type: 'success',
        },
      ],
    };

    tasks.unshift(task);
    grabJobs[role] = grabJobs[role].filter((entry) => entry.id !== id);
    worker.stats.grabCount += 1;
    return [200, { task, grabCount: worker.stats.grabCount }];
  });

  mock.onPost(/\/worker\/grab\/[^/]+\/decline$/).reply((config) => {
    const id = segments(config)[2];
    const role: WorkerRole = grabJobs.tech.some((job) => job.id === id) ? 'tech' : 'designer';
    grabJobs[role] = grabJobs[role].filter((entry) => entry.id !== id);
    const worker = workers[role];
    worker.creditScore = creditAfterReject(worker.creditScore);
    worker.stats.rejectCount += 1;
    return [200, { creditScore: worker.creditScore }];
  });

  /* learning */
  mock.onGet('/worker/courses').reply(() => [
    200,
    {
      items: courses.map((course) => ({ ...course, hasExam: Boolean(examBank[course.id]?.length) })),
      total: courses.length,
    } satisfies PageResult<Course>,
  ]);

  mock.onPost(/\/worker\/courses\/[^/]+\/progress$/).reply((config) => {
    const courseId = segments(config)[2];
    const course = courses.find((entry) => entry.id === courseId);
    if (!course) return fail(404, 'not_found', 'Course not found.');
    const body = parse<{ chapterIndex?: number }>(config.data);
    const index = Math.max(0, Math.min(body.chapterIndex ?? 0, course.chapters.length - 1));
    const progress = Math.round(((index + 1) / course.chapters.length) * 100);
    course.progress = Math.max(course.progress, progress);
    course.completed = course.progress >= 100;

    const exam = learningExams.find((entry) => entry.courseId === courseId);
    if (exam) exam.learnProgress = course.progress;
    return [200, course];
  });

  mock.onGet('/worker/learning-exams').reply(() => [200, learningExams]);

  mock.onGet(/\/worker\/exams\/[^/]+$/).reply((config) => {
    const courseId = segments(config)[2];
    const bank = examBank[courseId];
    if (!bank?.length || !courses.some((item) => item.id === courseId && item.completed))
      return fail(400, 'training_exam_unavailable', 'Exam unavailable.');
    return [200, bank.map(({ answerIndex: _answerIndex, ...question }) => question)];
  });

  mock.onPost(/\/worker\/exams\/[^/]+\/submit$/).reply((config) => {
    const courseId = segments(config)[2];
    const bank = examBank[courseId];
    if (!bank?.length || !courses.some((item) => item.id === courseId && item.completed))
      return fail(400, 'training_exam_unavailable', 'Exam unavailable.');
    const body = parse<{ answers?: number[] }>(config.data);
    const answers = body.answers ?? [];
    if (answers.length !== bank.length) {
      return fail(400, 'exam_incomplete', 'Answer every question.');
    }

    const result = scoreExam(
      answers,
      bank.map((question) => question.answerIndex),
    );
    const course = courses.find((entry) => entry.id === courseId);
    const exam = learningExams.find((entry) => entry.courseId === courseId);
    if (exam) {
      exam.onlineExam = result.passed ? 'passed' : 'failed';
      exam.certStatus = result.passed
        ? text('Awaiting practical', 'Menunggu praktikal', '待线下考试')
        : text('Exam not passed', 'Peperiksaan gagal', '考试未通过');
    }
    if (course && result.passed) course.examPassed = true;
    return [200, result];
  });

  /* certificates, identity, insurance */
  mock.onGet('/worker/cert-centers').reply(() => [
    200,
    {
      centers: credentials.certCenters,
      sessions: credentials.certSessions,
      sessionOptions: credentials.certSessions.map((name) => ({
        id: name, name, centerId: '',
        examAt: name.slice(0, 10) + (name.endsWith('AM') ? ' 09:00' : ' 14:00'),
      })),
    },
  ]);

  mock.onPost('/worker/cert-applications').reply((config) => {
    const body = parse<{ courseId?: string }>(config.data);
    const exam = learningExams.find((entry) => entry.courseId === body.courseId);
    if (exam) {
      exam.offlineExam = 'pending';
      exam.certStatus = text('Awaiting practical', 'Menunggu praktikal', '待线下考试');
    }
    return [201, { success: true }];
  });

  mock.onGet('/worker/certs').reply((config) => {
    const role = roleOf(param(config, 'role'));
    const items = credentials.certs[role];
    return [200, { items, total: items.length } satisfies PageResult<CertRecord>];
  });

  mock.onPost('/worker/certs').reply((config) => {
    const body = parse<{
      role?: WorkerRole;
      kind?: 'cidb' | 'other';
      name?: string;
      number?: string;
      validUntil?: string;
      photos?: string[];
    }>(config.data);
    if (!body.name || !body.number || !body.validUntil) {
      return fail(400, 'cert_required', 'Certificate details are incomplete.');
    }
    const role = roleOf(body.role);
    const record: CertRecord = {
      id: `CERT-${Date.now()}`,
      kind: body.kind === 'cidb' ? 'cidb' : 'other',
      name: text(body.name, body.name, body.name),
      number: body.number,
      validUntil: body.validUntil,
      status: 'pending',
      photoCount: (body.photos ?? []).length,
    };
    credentials.certs[role] = [record, ...credentials.certs[role]];
    return [201, record];
  });

  mock.onGet('/worker/real-name').reply((config) => [
    200,
    credentials.realName[roleOf(param(config, 'role'))],
  ]);

  mock.onPost('/worker/real-name').reply((config) => {
    const body = parse<{
      role?: WorkerRole;
      name?: string;
      idType?: 'mykad' | 'passport';
      idNumber?: string;
    }>(config.data);
    if (!body.name || !body.idNumber) {
      return fail(400, 'realname_required', 'Name and document number are required.');
    }
    const role = roleOf(body.role);
    credentials.realName[role] = {
      status: 'pending',
      name: body.name,
      idType: body.idType === 'passport' ? 'passport' : 'mykad',
      idNumber: body.idNumber.replace(/.(?=.{4})/g, '*'),
      verifiedAt: undefined,
    };
    return [201, credentials.realName[role]];
  });

  mock.onGet('/worker/insurance').reply((config) => [
    200,
    credentials.insurance[roleOf(param(config, 'role'))],
  ]);

  mock.onPost('/worker/insurance').reply((config) => {
    const body = parse<{
      role?: WorkerRole;
      provider?: string;
      policyNo?: string;
      coverage?: string;
      validUntil?: string;
      photos?: string[];
    }>(config.data);
    if (!body.provider || !body.policyNo || !body.coverage) {
      return fail(400, 'insurance_required', 'Insurance details are incomplete.');
    }
    const role = roleOf(body.role);
    credentials.insurance[role] = {
      status: 'pending',
      provider: body.provider,
      policyNo: body.policyNo,
      coverage: text(body.coverage, body.coverage, body.coverage),
      validUntil: body.validUntil ?? '',
      photoCount: (body.photos ?? []).length,
    };
    return [201, credentials.insurance[role]];
  });

  /* earnings, ratings, catalogue */
  mock.onGet('/worker/earnings').reply((config) => {
    const role = roleOf(param(config, 'role'));
    const items = earnings[role];
    const summary = earningsSummary(items.map((row) => ({ laborFee: row.laborFee, settled: row.settled })));
    return [200, { items, total: summary.total, settled: summary.settled, pending: summary.pending } as unknown as PageResult<EarningRow>];
  });

  mock.onGet('/worker/ratings').reply((config) => {
    const role = roleOf(param(config, 'role'));
    const items = ratings[role];
    return [200, { items, total: items.length } satisfies PageResult<Rating>];
  });

  mock.onGet('/worker/aux-materials').reply(() => [
    200,
    auxiliaryCatalog.map((item) => ({
      id: item.id,
      name: item.name,
      qty: '',
      unitPrice: item.price,
    })) satisfies AuxMaterial[],
  ]);

  return mock;
}
