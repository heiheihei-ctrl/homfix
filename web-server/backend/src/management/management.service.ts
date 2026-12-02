import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Document, document, json, records } from '../mobile/mobile.utils';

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
  coupons: {
    fields: ['name', 'validity', 'value', 'minSpend', 'status'],
    numbers: ['value', 'minSpend'],
    strings: ['name', 'validity', 'status'],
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
      'enrolled',
      'completed',
      'status',
      'cover',
      'chapters',
      'exam',
    ],
    numbers: ['enrolled', 'completed'],
    strings: ['code', 'name', 'type', 'intro', 'category', 'lecturer', 'status', 'cover'],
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
    fields: ['category', 'days', 'terms', 'status'],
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
    fields: ['name', 'phone', 'type', 'reason', 'status'],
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

@Injectable()
export class ManagementService {
  constructor(private readonly prisma: PrismaService) {}

  private spec(module: string): ModuleSpec {
    const spec = MODULES[module];
    if (!spec) throw new NotFoundException(`未知模块：${module}`);
    return spec;
  }

  async list(module: string): Promise<{ items: Array<Document & { id: string }>; total: number }> {
    this.spec(module);
    const rows = await this.prisma.managementRecord.findMany({
      where: { module },
      orderBy: { createdAt: 'desc' },
    });
    const items = rows.map((row) => ({
      ...document(row.data),
      id: row.id,
      createdAt: row.createdAt.toISOString(),
    }));
    return { items, total: items.length };
  }

  async save(input: { module: string; id?: string; data: Document }) {
    const { module, id, data } = input;
    const spec = this.spec(module);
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

    const name = cleaned.name;
    if (NAME_REQUIRED.has(module) && (typeof name !== 'string' || !name)) {
      throw new BadRequestException('名称不能为空');
    }

    if (typeof cleaned.orderNo === 'string' && cleaned.orderNo) {
      const order = await this.prisma.order.findUnique({ where: { orderNo: cleaned.orderNo } });
      if (!order) throw new BadRequestException('关联订单不存在，请填写真实订单号');
    }

    if (id) {
      const existing = await this.prisma.managementRecord.findFirst({ where: { id, module } });
      if (!existing) throw new NotFoundException('记录不存在');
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
              ...(old.titleZhTw ? { titleZhTw: old.titleZhTw } : {}),
              ...(chapter.content === old.content && old.contentZhTw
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
      const updated = await this.prisma.managementRecord.update({
        where: { id },
        data: { data: json(merged) },
      });
      return { ...document(updated.data), id: updated.id, createdAt: updated.createdAt.toISOString() };
    }

    const created = await this.prisma.managementRecord.create({
      data: { module, data: json(cleaned) },
    });
    return { ...document(created.data), id: created.id, createdAt: created.createdAt.toISOString() };
  }

  async remove(module: string, id: string): Promise<{ success: true }> {
    this.spec(module);
    const result = await this.prisma.managementRecord.deleteMany({ where: { module, id } });
    if (!result.count) throw new NotFoundException('记录不存在');
    return { success: true };
  }
}
