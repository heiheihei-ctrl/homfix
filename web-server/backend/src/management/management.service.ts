import { loadCourses } from '../mobile/mobile-courses';
import { readPrivateImage } from '../mobile/mobile-uploads';
import { practicalSession, resolvePracticalSession } from './practical-sessions';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { categoryNames, initializeMaterialCategories, MATERIAL_CATEGORY_MODULE, materialCategoryFields } from '../common/utils/material-categories';
import { initializeMaterialCatalog, MATERIAL_MODULE, materialFields } from '../common/utils/material-catalog';
import { validatePracticalReview } from './practical-review';
import { PrismaService } from '../prisma/prisma.service';
import {
  loadSkillDictionary, normalizeSkillList, SKILL_DICTIONARY_ID,
  SKILL_DICTIONARY_MODULE, validateSkillSelection,
} from '../common/utils/skills';
import { chineseDisplayText, Document, document, json, records, strings } from '../mobile/mobile.utils';
import { applyAfterSalesStatus } from '../mobile/after-sales-status';

function examText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  const translations = document(value);
  return String(translations['zh-CN'] ?? translations.zh ?? translations.en ?? '').trim();
}

function preserveExamTranslations(current: Document, previous: Document): Document {
  const byId = new Map(records(previous.questions).map((question) => [question.id, question]));
  return {
    ...current,
    questions: records(current.questions).map((question) => {
      const old = byId.get(question.id);
      if (!old) return question;
      const oldOptions: unknown[] = Array.isArray(old.options) ? old.options : [];
      const options: unknown[] = Array.isArray(question.options) ? question.options : [];
      return {
        ...question,
        prompt:
          typeof question.prompt === 'string' && examText(question.prompt) === examText(old.prompt)
            ? old.prompt
            : question.prompt,
        options: options.map((option) =>
          typeof option === 'string'
            ? (oldOptions.find((previousOption) => examText(previousOption) === option) ?? option)
            : option,
        ),
      };
    }),
  };
}

interface ModuleSpec {
  /** 允许写入并返回的字段 */
  fields: string[];
  /** 必须为数字的字段 */
  numbers?: string[];
  /** 必须为字符串数组的字段 */
  arrays?: string[];
  /** 必须为字符串的字段 */
  strings?: string[];
}

/**
 * 后台各业务模块的字段白名单。
 * 所有内容都持久化在 management_records 表，页面不再保留任何演示数组。
 */
const MODULES: Record<string, ModuleSpec> = {
  [MATERIAL_MODULE]: {
    fields: ['name', 'kind', 'categoryId', 'brand', 'model', 'supplier', 'unit', 'skills', 'status', 'images', 'purchasePrice', 'salePrice', 'nameZhTw', 'nameEn', 'nameMs', 'modelZhTw', 'modelEn', 'modelMs'],
    arrays: ['skills', 'images'],
    numbers: ['purchasePrice', 'salePrice'],
    strings: ['name', 'kind', 'categoryId', 'brand', 'model', 'supplier', 'unit', 'status', 'nameZhTw', 'nameEn', 'nameMs', 'modelZhTw', 'modelEn', 'modelMs'],
  },
  [MATERIAL_CATEGORY_MODULE]: {
    fields: ['code', 'name', 'nameEn', 'nameMs', 'nameZhTw'],
    strings: ['code', 'name', 'nameEn', 'nameMs', 'nameZhTw'],
  },
  coupons: {
    fields: ['name', 'nameZhTw', 'nameEn', 'nameMs', 'validity', 'value', 'minSpend', 'status'],
    numbers: ['value', 'minSpend'],
    strings: ['name', 'nameZhTw', 'nameEn', 'nameMs', 'validity', 'status'],
  },
  stores: {
    fields: ['name', 'center', 'manager', 'phone', 'status', 'openedAt'],
    strings: ['name', 'center', 'manager', 'phone', 'status', 'openedAt'],
  },
  partners: {
    fields: [
      'name',
      'regNo',
      'city',
      'phone',
      'categories',
      'technicians',
      'monthlyOrders',
      'monthlyGmv',
      'slaRate',
      'level',
      'status',
    ],
    numbers: ['technicians', 'monthlyOrders', 'monthlyGmv', 'slaRate'],
    arrays: ['categories'],
    strings: ['name', 'regNo', 'city', 'phone', 'level', 'status'],
  },
  projects: {
    fields: ['name', 'code', 'orderNo', 'serviceName', 'supervisor', 'progress', 'status'],
    numbers: ['progress'],
    strings: ['name', 'code', 'orderNo', 'serviceName', 'supervisor', 'status'],
  },
  inspections: {
    fields: ['name', 'code', 'orderNo', 'project', 'inspector', 'date', 'result'],
    strings: ['name', 'code', 'orderNo', 'project', 'inspector', 'date', 'result'],
  },
  courses: {
    fields: [
      'code',
      'name',
      'type',
      'intro',
      'category',
      'lecturer',
      'nameZhTw', 'nameEn', 'nameMs', 'introZhTw', 'introEn', 'introMs',
      'enrolled',
      'completed',
      'status',
      'cover',
      'chapters',
      'exam',
      'skills',
    ],
    numbers: ['enrolled', 'completed'],
    arrays: ['skills'],
    strings: ['code', 'name', 'type', 'intro', 'category', 'lecturer', 'status', 'cover', 'nameZhTw', 'nameEn', 'nameMs', 'introZhTw', 'introEn', 'introMs'],
  },
  certificates: {
    fields: ['name', 'technician', 'issuedAt', 'expireAt', 'status'],
    strings: ['name', 'technician', 'issuedAt', 'expireAt', 'status'],
  },
  tickets: {
    fields: ['name', 'orderNo', 'owner', 'priority', 'status', 'note'],
    strings: ['name', 'orderNo', 'owner', 'priority', 'status', 'note'],
  },
  'after-sales': {
    fields: [
      'name',
      'orderNo',
      'customerName',
      'phone',
      'serviceName',
      'city',
      'type',
      'issue',
      'stage',
      'status',
      'handler',
      'sla',
      'note',
      'timeline',
      'photos',
      'compensation',
      'technicianName',
    ],
    numbers: ['stage', 'compensation'],
    strings: [
      'name',
      'orderNo',
      'customerName',
      'phone',
      'serviceName',
      'city',
      'type',
      'issue',
      'status',
      'handler',
      'sla',
      'note',
      'technicianName',
    ],
  },
  'warranty-rules': {
    fields: ['serviceIds', 'category', 'days', 'terms', 'status'],
    arrays: ['serviceIds'],
    numbers: ['days'],
    strings: ['category', 'terms', 'status'],
  },
  'pricing-rules': {
    fields: ['name', 'kind', 'key', 'amount', 'status'],
    numbers: ['amount'],
    strings: ['name', 'kind', 'key', 'status'],
  },
  'risk-control': {
    fields: ['name', 'orderNo', 'kind', 'score', 'result', 'owner', 'status', 'note'],
    numbers: ['score'],
    strings: ['name', 'orderNo', 'kind', 'result', 'owner', 'status', 'note'],
  },
  blacklist: {
    fields: ['name', 'phone', 'technicianId', 'type', 'reason', 'status'],
    numbers: ['technicianId'],
    strings: ['name', 'phone', 'type', 'reason', 'status'],
  },
  settings: {
    fields: [
      'contractThreshold',
      'defaultWarrantyDays',
      'urgentFee',
      'cancellationFeeHours',
      'cancellationFeeRate',
      'quoteNote',
    ],
    numbers: [
      'contractThreshold',
      'defaultWarrantyDays',
      'urgentFee',
      'cancellationFeeHours',
      'cancellationFeeRate',
    ],
    strings: ['quoteNote'],
  },
  'cert-applications': {
    fields: [
      'name',
      'candidate',
      'phone',
      'courseId',
      'courseName',
      'centerId',
      'sessionId',
      'examType',
      'status',
      'certNumber',
      'examAt',
      'examPhoto',
      'note',
      'technicianId',
      'createdAt',
    ],
    strings: [
      'name',
      'candidate',
      'phone',
      'courseId',
      'centerId',
      'sessionId',
      'examType',
      'status',
      'certNumber',
      'note',
    ],
  },
  'cert-sessions': {
    fields: ['name', 'centerName', 'date', 'time', 'capacity', 'enrolled', 'status'],
    numbers: ['capacity', 'enrolled'],
    strings: ['name', 'centerName', 'date', 'time', 'status'],
  },
  'cert-centers': {
    fields: ['name', 'city', 'nextSession', 'status'],
    strings: ['name', 'city', 'nextSession', 'status'],
  },
  withdrawals: {
    fields: [
      'technicianId',
      'technicianName',
      'amount',
      'method',
      'account',
      'status',
      'requestedAt',
      'note',
    ],
    numbers: ['amount'],
    strings: ['technicianName', 'method', 'account', 'status', 'note'],
  },
  'worker-credentials': {
    fields: [
      'technicianId',
      'technicianName',
      'kind',
      'name',
      'idType',
      'idNumber',
      'provider',
      'policyNo',
      'coverage',
      'validUntil',
      'status',
      'rejectReason',
      'photos',
      'submittedAt',
      'verifiedAt',
    ],
    strings: [
      'technicianName',
      'kind',
      'name',
      'idType',
      'idNumber',
      'provider',
      'policyNo',
      'coverage',
      'validUntil',
      'status',
      'rejectReason',
      'submittedAt',
      'verifiedAt',
    ],
  },
  'worker-certs': {
    fields: [
      'technicianId',
      'technicianName',
      'kind',
      'name',
      'number',
      'validUntil',
      'photos',
      'status',
      'rejectReason',
      'submittedAt',
    ],
    strings: [
      'technicianName',
      'kind',
      'name',
      'number',
      'validUntil',
      'status',
      'rejectReason',
      'submittedAt',
    ],
  },
};

const NAME_REQUIRED = new Set([
  'coupons',
  'stores',
  'partners',
  'projects',
  'inspections',
  'courses',
  'certificates',
  'tickets',
  'pricing-rules',
  'risk-control',
  'cert-applications',
  'cert-sessions',
  'worker-certs',
]);

const MAX_STRING = 500;
const WORKER_REVIEW_MODULES = new Set(['worker-certs', 'worker-credentials']);

interface WorkerReviewRow {
  id: string;
  data: unknown;
  createdAt: Date;
  updatedAt: Date;
  photoCount: number;
}

function credentialTechnicianId(value: unknown): string {
  if (typeof value !== 'number' && typeof value !== 'string') return '';
  return /^[1-9]\d*$/.test(String(value)) ? String(value) : '';
}

function fillInsuranceIdentities(rows: WorkerReviewRow[]): void {
  // 与师傅端 findCredential 一致，按更新时间和记录 ID 取最新实名资料。
  const identities = new Map<string, WorkerReviewRow>();
  for (const row of rows) {
    const data = document(row.data);
    if (data.kind !== 'real-name') continue;
    const key = credentialTechnicianId(data.technicianId);
    if (!key) continue;
    const previous = identities.get(key);
    if (!previous || row.updatedAt > previous.updatedAt ||
        (row.updatedAt.getTime() === previous.updatedAt.getTime() && row.id > previous.id)) {
      identities.set(key, row);
    }
  }

  for (const row of rows) {
    const data = document(row.data);
    if (data.kind !== 'insurance') continue;
    const match = identities.get(credentialTechnicianId(data.technicianId));
    if (!match) continue;
    const identity = document(match.data);
    for (const key of ['name', 'idNumber', 'idType']) {
      if (!data[key] && typeof identity[key] === 'string') data[key] = identity[key];
    }
  }
}

@Injectable()
export class ManagementService {
  constructor(private readonly prisma: PrismaService) {}

  private spec(module: string): ModuleSpec {
    const spec = MODULES[module];
    if (!spec) throw new NotFoundException(`未知模块：${module}`);
    return spec;
  }

  async list(module: string, summary = false): Promise<{ items: Array<Document & { id: string }>; total: number }> {
    if (WORKER_REVIEW_MODULES.has(module)) {
      const rows = await this.prisma.$queryRaw<WorkerReviewRow[]>`
        SELECT id, data - 'photos' - 'idNumberHash' AS data, "createdAt", "updatedAt",
          CASE WHEN jsonb_typeof(data->'photos') = 'array'
            THEN jsonb_array_length(data->'photos') ELSE 0 END AS "photoCount"
        FROM management_records
        WHERE module = ${module}
        ORDER BY "createdAt" DESC
      `;
      if (module === 'worker-credentials') fillInsuranceIdentities(rows);
      const items = rows.map(({ id, data, createdAt, photoCount }) => ({
        ...Object.fromEntries(Object.entries(document(data)).map(([key, value]) =>
          ['idNumber', 'policyNo', 'number'].includes(key) && typeof value === 'string'
            ? [key, value.length > 4 ? '****' + value.slice(-4) : '****'] : [key, value])),
        id, createdAt: createdAt.toISOString(), photoCount,
      }));
      return { items, total: items.length };
    }
    if (module === SKILL_DICTIONARY_MODULE) {
      const [skills, record] = await Promise.all([
        loadSkillDictionary(this.prisma),
        this.prisma.managementRecord.findUnique({ where: { id: SKILL_DICTIONARY_ID } }),
      ]);
      return { items: [{ id: SKILL_DICTIONARY_ID, skills, labels: document(document(record?.data).labels) }], total: 1 };
    }
    this.spec(module);
    if (module === MATERIAL_MODULE || module === MATERIAL_CATEGORY_MODULE) {
      await this.prisma.$transaction(async (db) => {
        await initializeMaterialCatalog(db);
        await initializeMaterialCategories(db);
      });
    }
    const rows = await this.prisma.managementRecord.findMany({
      where: { module },
      orderBy: { createdAt: 'desc' },
    });
    const items = rows.map((row) => ({
      ...document(row.data),
      id: row.id,
      createdAt: row.createdAt.toISOString(),
    }));
    if (module === MATERIAL_MODULE) {
      const names = await categoryNames(this.prisma);
      for (const item of items as Array<Document & { id: string }>) {
        item.category = names.get(String(item.categoryId ?? '')) ?? item.category;
      }
    }
    if (module === 'cert-applications' && items.length) {
      await this.localizeCertApplications(items);
    }
    return { items, total: items.length };
  }

  async reviewPhotos(module: string, id: string) {
    if (!WORKER_REVIEW_MODULES.has(module)) throw new NotFoundException();
    const [row] = await this.prisma.$queryRaw<Array<{ photos: unknown }>>`
      SELECT data->'photos' AS photos FROM management_records WHERE module = ${module} AND id = ${id}
    `;
    if (!row) throw new NotFoundException();
    const photos = await Promise.all(strings(row.photos).map(async ref => {
      if (!ref.startsWith('private:')) return ref.startsWith('data:image/') ? ref : '';
      const { type, bytes } = await readPrivateImage(ref);
      return 'data:' + type + ';base64,' + bytes.toString('base64');
    }));
    return { photos: photos.filter(Boolean) };
  }

  private async localizeCertApplications(items: Document[]) {
    const missingNames = items.filter((item) => !chineseDisplayText(item.candidate));
    const phones = [...new Set(missingNames.map((item) => chineseDisplayText(item.phone)).filter(Boolean))];
    const [courses, accounts, sessionRows] = await Promise.all([
      this.prisma.managementRecord.findMany({ where: { module: 'courses' } }),
      phones.length
        ? this.prisma.mobileAccount.findMany({
            where: { kind: 'worker', phone: { in: phones } },
            select: { phone: true, profile: true },
          })
        : [],
      items.some((item) => item.sessionId)
        ? this.prisma.managementRecord.findMany({ where: { module: 'cert-sessions' } })
        : [],
    ]);
    const sessions = sessionRows.map(practicalSession);
    const courseNames = new Map(courses.map((row) => {
      const course = document(row.data);
      return [String(course.code ?? row.id), chineseDisplayText(course.name)] as const;
    }));
    const workerNames = new Map(accounts.map(({ phone, profile }) =>
      [phone, chineseDisplayText(document(profile).name)] as const,
    ));

    for (const item of items) {
      const session = resolvePracticalSession(
        sessions, String(item.sessionId ?? ''), String(item.centerId ?? ''),
      );
      item.examAt = session?.examAt || undefined;
      item.sessionName = session?.name;
      const courseName = courseNames.get(chineseDisplayText(item.courseId))
        || chineseDisplayText(item.courseName);
      const title = chineseDisplayText(item.name);
      const label = item.examType === 'ONLINE' ? '线上理论考核' : '线下实操考核';
      item.courseName = courseName;
      item.name = !title || / · (practical exam|线下实操考核)$/.test(title)
        ? [courseName, label].filter(Boolean).join(' · ')
        : title;
      item.candidate = chineseDisplayText(item.candidate)
        || workerNames.get(chineseDisplayText(item.phone)) || '';
    }
  }

  async save(input: { module: string; id?: string; data: Document }) {
    const { module, id, data } = input;
    if (module === SKILL_DICTIONARY_MODULE) {
      if (!Array.isArray(data.skills) || data.skills.some((skill) => typeof skill !== 'string')) {
        throw new BadRequestException('技能字典必须是文本列表');
      }
      const skills = normalizeSkillList(data.skills);
      if (skills.length > 100 || skills.some((skill) => skill.length > 40 || /[,，]/.test(skill)) ||
          new Set(skills.map((skill) => skill.toLowerCase())).size !== skills.length) {
        throw new BadRequestException('技能名称不可重复、包含逗号或超过 40 字，最多 100 项');
      }
      const previous = await this.prisma.managementRecord.findUnique({ where: { id: SKILL_DICTIONARY_ID } });
      const stored = document(document(previous?.data).labels);
      const incoming = document(data.labels);
      const labels = Object.fromEntries(skills.map((skill) => {
        const source = document(incoming[skill] ?? stored[skill]);
        return [skill, Object.fromEntries(['zh-TW', 'en', 'ms'].flatMap((locale) => {
          const value = source[locale];
          if (typeof value !== 'string' || !value.trim()) return [];
          if (value.length > 80) throw new BadRequestException('Skill translation is too long.');
          return [[locale, value.trim()]];
        }))];
      }));
      const payload = json({ skills, labels });
      const record = await this.prisma.managementRecord.upsert({
        where: { id: SKILL_DICTIONARY_ID },
        create: { id: SKILL_DICTIONARY_ID, module, data: payload },
        update: { data: payload },
      });
      return { id: record.id, skills, labels };
    }
    const spec = this.spec(module);
    if (id && (module === 'worker-credentials' || module === 'worker-certs') &&
        (data.status === 'APPROVED' || data.status === 'REJECTED') &&
        Object.keys(data).every((key) =>
          key === 'status' || key === 'rejectReason' || (module === 'worker-certs' && key === 'name'))) {
      const status = data.status;
      const rejectReason = status === 'REJECTED' && typeof data.rejectReason === 'string'
        ? data.rejectReason.trim().slice(0, MAX_STRING)
        : '';
      const decision = JSON.stringify({
        status, rejectReason, verifiedAt: status === 'APPROVED' ? new Date().toISOString() : '',
      });
      const [updated] = await this.prisma.$queryRaw<Array<{ id: string; createdAt: Date }>>`
        UPDATE management_records
        SET data = data || ${decision}::jsonb
        WHERE id = ${id} AND module = ${module}
          AND COALESCE(NULLIF(data->>'status', ''), 'PENDING') = 'PENDING'
        RETURNING id, "createdAt"
      `;
      if (!updated) throw new ConflictException('记录已审核或不存在，请刷新后查看。');
      return { id: updated.id, createdAt: updated.createdAt.toISOString(), status, rejectReason };
    }
    if (WORKER_REVIEW_MODULES.has(module)) throw new BadRequestException('仅可审核已提交的证件。');
    const cleaned: Document = {};

    for (const field of spec.fields) {
      const value = data[field];
      if (value === undefined) continue;
      cleaned[field] = value;
    }

    for (const field of spec.numbers ?? []) {
      const value = cleaned[field];
      if (value === undefined || value === null || value === '') continue;
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0) {
        throw new BadRequestException(`${field} 必须是非负数字`);
      }
      cleaned[field] = number;
    }

    for (const field of spec.arrays ?? []) {
      const value = cleaned[field];
      if (value === undefined || value === null) continue;
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        throw new BadRequestException(`${field} 必须为文本数组`);
      }
      cleaned[field] = value.map((item) => String(item).trim()).filter(Boolean);
    }

    for (const field of spec.strings ?? []) {
      const value = cleaned[field];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'string') throw new BadRequestException(`${field} 必须为文本`);
      const text = value.trim();
      if (text.length > MAX_STRING) throw new BadRequestException(`${field} 内容过长`);
      cleaned[field] = text;
    }

    if (module === 'warranty-rules') {
      if (cleaned.days !== undefined && !Number.isSafeInteger(cleaned.days)) {
        throw new BadRequestException('质保天数必须为非负整数');
      }
      if (!id || cleaned.serviceIds !== undefined) {
        const serviceIds = [...new Set(strings(cleaned.serviceIds))];
        const ids = serviceIds.map(Number);
        if (!ids.length || ids.some((serviceId, index) =>
          !Number.isSafeInteger(serviceId) || serviceId < 1 || String(serviceId) !== serviceIds[index],
        )) {
          throw new BadRequestException('请选择至少一项有效服务');
        }
        const count = await this.prisma.serviceItem.count({ where: { id: { in: ids } } });
        if (count !== ids.length) throw new BadRequestException('所选服务不存在，请刷新后重试');
        cleaned.serviceIds = serviceIds;
      }
    }

    if (module === 'courses') {
      const chapters = cleaned.chapters;
      if (!Array.isArray(chapters) || !chapters.length) {
        throw new BadRequestException('培训课程至少需要一个章节');
      }
      cleaned.chapters = chapters.map((entry, index) => {
        if (typeof entry === 'string') {
          const name = entry.trim();
          if (!name) throw new BadRequestException(`第 ${index + 1} 章节名称不能为空`);
          return name;
        }
        const item = document(entry);
        const name = String(item.name ?? '').trim();
        if (!name) throw new BadRequestException(`第 ${index + 1} 章节名称不能为空`);
        return {
          name,
          content: String(item.content ?? '').trim(),
          ...Object.fromEntries(['titleZhTw', 'titleEn', 'titleMs', 'contentZhTw'].flatMap((key) =>
            typeof item[key] === 'string' ? [[key, String(item[key]).trim()]] : [])),
          contentEn: String(item.contentEn ?? '').trim(),
          contentMs: String(item.contentMs ?? '').trim(),
          videoUrl: String(item.videoUrl ?? '').trim(),
          attachmentUrl: String(item.attachmentUrl ?? '').trim(),
          attachmentName: String(item.attachmentName ?? '').trim(),
        };
      });

      if (cleaned.exam !== undefined) {
        const exam = document(cleaned.exam);
        const rawPass = Number(exam.passScore ?? 80);
        const passScore = Number.isFinite(rawPass)
          ? Math.min(100, Math.max(0, Math.round(rawPass)))
          : 80;
        const questions = records(exam.questions)
          .map((question, index) => {
            const options = Array.isArray(question.options)
              ? question.options
                  .filter((option) => examText(option))
                  .map((option) => (typeof option === 'string' ? option.trim() : option))
              : [];
            const rawAnswer = Number(question.answerIndex ?? 0);
            const answerIndex =
              Number.isInteger(rawAnswer) && rawAnswer >= 0 && rawAnswer < options.length
                ? rawAnswer
                : 0;
            const rawScore = Number(question.score ?? 10);
            return {
              id: String(question.id ?? '').trim() || `Q${index + 1}`,
              prompt: question.prompt ?? '',
              options,
              answerIndex,
              score: Number.isFinite(rawScore) && rawScore > 0 ? rawScore : 10,
            };
          })
          .filter((question) => {
            const prompt = question.prompt;
            const filled =
              typeof prompt === 'string'
                ? Boolean(prompt.trim())
                : Object.keys(document(prompt)).length > 0;
            return filled && question.options.length > 0;
          });
        cleaned.exam = { passScore, questions };
      }
    }

    if (module === MATERIAL_MODULE) Object.assign(cleaned, await materialFields(this.prisma, cleaned));
    if (module === MATERIAL_CATEGORY_MODULE) {
      Object.assign(cleaned, await materialCategoryFields(this.prisma, cleaned, id));
    }

    if (module === 'blacklist' && cleaned.type === 'TECHNICIAN' && !cleaned.technicianId && !cleaned.phone) {
      throw new BadRequestException('请提供技师编号或手机号。');
    }
    const name = cleaned.name;
    if (NAME_REQUIRED.has(module) && (typeof name !== 'string' || !name)) {
      throw new BadRequestException('名称不能为空');
    }

    if (typeof cleaned.orderNo === 'string' && cleaned.orderNo) {
      const order = await this.prisma.order.findUnique({ where: { orderNo: cleaned.orderNo } });
      if (!order) throw new BadRequestException('关联订单不存在，请填写真实订单号');
    }

    if (!id && module === 'courses' && Array.isArray(cleaned.skills)) {
      cleaned.skills = await validateSkillSelection(this.prisma, normalizeSkillList(cleaned.skills));
    }
    if (id) {
      const existing = await this.prisma.managementRecord.findFirst({ where: { id, module } });
      if (!existing) throw new NotFoundException('记录不存在');
      if (module === 'after-sales' && (document(existing.data).decision ||
          document(existing.data).cancelled || document(existing.data).status === 'DONE' ||
          ('orderNo' in cleaned && cleaned.orderNo !== document(existing.data).orderNo))) {
        throw new ConflictException('售后工单已关联处理记录或已结束，不能直接修改');
      }
      if (module === 'courses' && Array.isArray(cleaned.skills)) {
        cleaned.skills = await validateSkillSelection(
          this.prisma, normalizeSkillList(cleaned.skills), normalizeSkillList(document(existing.data).skills),
        );
      }
      // 课程中文内容被修改时，同步失效旧的英/马来文翻译，避免技师端切换语言后显示旧文案
      if (module === 'courses') {
        const previous = document(existing.data);
        if (cleaned.exam !== undefined) {
          cleaned.exam = preserveExamTranslations(document(cleaned.exam), document(previous.exam));
        }
        if (typeof cleaned.name === 'string' && cleaned.name !== String(previous.name ?? '')) {
          cleaned.nameEn = cleaned.name;
          cleaned.nameMs = cleaned.name;
        }
        if (typeof cleaned.intro === 'string' && cleaned.intro !== String(previous.intro ?? '')) {
          cleaned.introEn = cleaned.intro;
          cleaned.introMs = cleaned.intro;
        }
        if (Array.isArray(cleaned.chapters)) {
          const previousChapters = Array.isArray(previous.chapters) ? previous.chapters : [];
          const chapters = cleaned.chapters.map((entry, index) => {
            if (typeof entry === 'string') return entry;
            const chapter = document(entry);
            const old = document(previousChapters[index]);
            if (chapter.name !== old.name) return chapter;
            return {
              ...chapter,
              ...(chapter.titleZhTw === undefined && old.titleZhTw ? { titleZhTw: old.titleZhTw } : {}),
              ...(chapter.contentZhTw === undefined && chapter.content === old.content && old.contentZhTw
                ? { contentZhTw: old.contentZhTw }
                : {}),
            };
          });
          const previousNames = previousChapters.map((entry) =>
            typeof entry === 'string' ? entry : String(document(entry).name ?? ''),
          );
          const previousEn = Array.isArray(previous.chapterEn)
            ? previous.chapterEn.map((entry) => String(entry))
            : [];
          const previousMs = Array.isArray(previous.chapterMs)
            ? previous.chapterMs.map((entry) => String(entry))
            : [];
          cleaned.chapters = chapters;
          const names = chapters.map((entry) =>
            typeof entry === 'string' ? entry : String(document(entry).name ?? ''),
          );
          // 仅章节名称变化时才重置对应翻译，编辑内容或视频不应丢掉英文/马来文标题
          cleaned.chapterEn = names.map((name, index) =>
            previousNames[index] === name ? previousEn[index] || name : name,
          );
          cleaned.chapterMs = names.map((name, index) =>
            previousNames[index] === name ? previousMs[index] || name : name,
          );
        }
      }
      // 合并旧数据：白名单之外的字段（如优惠券的已领取/已核销计数）不会被表单覆盖或清空
      const merged = { ...document(existing.data), ...cleaned };
      if (module === 'cert-applications') {
        const previous = { ...document(existing.data) };
        merged.courseId = previous.courseId;
        merged.technicianId = previous.technicianId;
        merged.sessionId = previous.sessionId;
        merged.centerId = previous.centerId;
        previous.examAt = await this.practicalExamTime(previous);
        merged.examAt = previous.examAt;
        merged.createdAt = previous.createdAt ?? existing.createdAt.toISOString();
        validatePracticalReview(merged, previous, id);
      }
      if (module === 'cert-applications' && merged.status === 'PASSED' && document(existing.data).status !== 'PASSED') {
        return this.prisma.$transaction(async db => {
          // Older applications only have the server-generated ID in the worker's application list.
          const linked = await db.mobileAccount.findFirst({
            where: { kind: 'worker', state: { path: ['certApplications'], array_contains: [{ id }] } },
          });
          if (!linked?.technicianId) throw new ConflictException('未找到关联的技师报名记录。');
          await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${linked.id} FOR UPDATE`;
          const account = await db.mobileAccount.findUniqueOrThrow({ where: { id: linked.id } });
          const application = records(document(account.state).certApplications).find(item => item.id === id);
          const course = (await loadCourses(db, account)).find(item => item.id === merged.courseId);
          if (!course?.examPassed || !course.completed || application?.courseId !== course.id ||
              account.technicianId !== linked.technicianId) throw new ConflictException('须先通过对应课程的理论考试。');
          const technicianId = linked.technicianId;
          await db.$queryRaw`SELECT id FROM technicians WHERE id = ${technicianId} FOR UPDATE`;
          const worker = await db.technician.findUniqueOrThrow({ where: { id: technicianId } });
          const owned = new Set(worker.skills.map(skill => skill.trim().toLowerCase()));
          const earned = normalizeSkillList(course.skills).filter(skill => !owned.has(skill.toLowerCase()));
          if (earned.length) await db.technician.update({
            where: { id: technicianId }, data: { skills: { push: earned } },
          });
          const reviewed = await db.managementRecord.update({
            where: { id, updatedAt: existing.updatedAt }, data: { data: json(merged) },
          });
          return { ...merged, id, createdAt: reviewed.createdAt.toISOString() };
        });
      }
      const updated = module === 'after-sales'
        ? await this.prisma.$transaction(async (transaction) => {
          const orderNo = document(existing.data).orderNo;
          if (typeof orderNo === 'string' && orderNo) {
            await transaction.$queryRaw`SELECT id FROM orders WHERE order_no = ${orderNo} FOR UPDATE`;
            const order = await transaction.order.findUnique({ where: { orderNo } });
            const change = order && applyAfterSalesStatus(order, id, merged.status);
            if (order && change) await transaction.order.update({ where: { id: order.id }, data: change });
          }
          return transaction.managementRecord.update({
            where: { id, updatedAt: existing.updatedAt },
            data: { data: json(merged) },
          });
        })
        : await this.prisma.managementRecord.update({
          where: module === 'cert-applications' ? { id, updatedAt: existing.updatedAt } : { id },
          data: { data: json(merged) },
        });
      return { ...document(updated.data), id: updated.id, createdAt: updated.createdAt.toISOString() };
    }

    if (module === 'cert-applications') {
      cleaned.examAt = await this.practicalExamTime(cleaned);
      if (!cleaned.examAt) throw new BadRequestException('请关联已设置考试时间的考核场次');
      validatePracticalReview(cleaned, {}, undefined);
    }
    const created = await this.prisma.managementRecord.create({
      data: { module, data: json(cleaned) },
    });
    return { ...document(created.data), id: created.id, createdAt: created.createdAt.toISOString() };
  }

  private async practicalExamTime(application: Document) {
    if (!application.sessionId) return undefined;
    const rows = await this.prisma.managementRecord.findMany({ where: { module: 'cert-sessions' } });
    return resolvePracticalSession(
      rows.map(practicalSession),
      String(application.sessionId),
      String(application.centerId ?? ''),
    )?.examAt || undefined;
  }

  async remove(module: string, id: string): Promise<{ success: true }> {
    this.spec(module);
    if (module === 'after-sales') {
      const existing = await this.prisma.managementRecord.findFirst({ where: { module, id } });
      if (existing) {
        const data = document(existing.data);
        if (data.orderNo || data.decision) throw new ConflictException('已关联订单的售后工单不能删除');
        await this.prisma.managementRecord.delete({ where: { id, updatedAt: existing.updatedAt } });
        return { success: true };
      }
    }
    if (module === MATERIAL_CATEGORY_MODULE) {
      const assigned = await this.prisma.managementRecord.findFirst({
        where: { module: MATERIAL_MODULE, data: { path: ['categoryId'], equals: id } },
      });
      if (assigned) throw new ConflictException('该分类仍有关联材料，请先调整材料分类');
    }
    const result = await this.prisma.managementRecord.deleteMany({ where: { module, id } });
    if (!result.count) throw new NotFoundException('记录不存在');
    return { success: true };
  }
}
