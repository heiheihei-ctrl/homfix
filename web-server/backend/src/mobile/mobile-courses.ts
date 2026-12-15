import type { MobileAccount, PrismaClient } from '@prisma/client';
import { normalizeSkillList } from '../common/utils/skills';
import { Document, document, records, strings } from './mobile.utils';

interface LocalizedText {
  en: string;
  ms: string;
  zh: string;
  'zh-CN': string;
  'zh-TW'?: string;
}

function localized(
  zhValue: unknown,
  enValue?: unknown,
  msValue?: unknown,
  traditionalValue?: unknown,
): LocalizedText {
  const zh = String(zhValue ?? '').trim();
  const en = String(enValue ?? '').trim() || zh;
  const ms = String(msValue ?? '').trim() || zh;
  const traditional = String(traditionalValue ?? '').trim();
  return { en, ms, zh, 'zh-CN': zh, ...(traditional ? { 'zh-TW': traditional } : {}) };
}

/**
 * 已观看章节：优先使用逐章记录；
 * 旧数据只有整体 progress 时，按进度推算前 N 节已观看。
 */
export function watchedChapterIndices(
  saved: Document,
  total: number,
  progress: number,
): number[] {
  const raw = Array.isArray(saved.watchedChapters) ? saved.watchedChapters : [];
  const indices = [
    ...new Set(
      raw
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0 && value < total),
    ),
  ].sort((a, b) => a - b);
  if (indices.length) return indices;
  const inferred = Math.min(total, Math.max(0, Math.round((progress / 100) * total)));
  return Array.from({ length: inferred }, (_, index) => index);
}

/**
 * 技师端「就业辅导」课程统一读取后台「培训与认证 > 培训课程」。
 * 课程内容（名称/简介/章节）完全来自 management_records，
 * 学习进度与考试结果仍保存在账号 state.courses 中，按课程 code 关联。
 */
export async function loadCourses(
  prisma: Pick<PrismaClient, 'managementRecord'>,
  account: Pick<MobileAccount, 'state'>,
): Promise<Document[]> {
  const rows = await prisma.managementRecord.findMany({
    where: { module: 'courses' },
    orderBy: { createdAt: 'asc' },
  });
  const savedEntries = records(document(account.state).courses);
  return rows.map((row) => {
    const data = document(row.data);
    const id = String(data.code ?? row.id);
    const saved = savedEntries.find((entry) => String(entry.id) === id) ?? {};
    const rawChapters = Array.isArray(data.chapters) ? data.chapters : [];
    const titles = strings(data.chapters);
    const titlesEn = strings(data.chapterEn);
    const titlesMs = strings(data.chapterMs);
    const exam = document(data.exam);
    const questions = records(exam.questions);
    const hasExam = questions.length > 0 && questions.every((question) =>
      Array.isArray(question.options) && question.options.length > 0 &&
      typeof question.answerIndex === 'number' && Number.isInteger(question.answerIndex) &&
      question.answerIndex >= 0 && question.answerIndex < question.options.length,
    );
    const progress = Number(saved.progress ?? 0);
    return {
      id,
      category: String(data.category ?? ''),
      skills: normalizeSkillList(data.skills),
      type: data.type === 'elective' ? 'elective' : 'required',
      name: localized(data.name, data.nameEn, data.nameMs, data.nameZhTw),
      intro: localized(data.intro, data.introEn, data.introMs, data.introZhTw),
      cover: String(data.cover ?? ''),
      progress,
      watchedChapters: watchedChapterIndices(saved, rawChapters.length, progress),
      completed: Boolean(saved.completed ?? false),
      examPassed: Boolean(saved.examPassed ?? false),
      hasExam,
      exam,
      chapters: rawChapters.map((entry, index) => {
        // 兼容旧的纯文本章节与新版的「章节名称 + 视频 + 附件」结构
        const item = document(entry);
        const title = typeof entry === 'string' ? entry : String(item.name ?? '');
        return {
          title: localized(title, item.titleEn ?? titlesEn[index], item.titleMs ?? titlesMs[index], item.titleZhTw),
          videoTitle: localized(title, item.titleEn ?? titlesEn[index], item.titleMs ?? titlesMs[index], item.titleZhTw),
          content: localized(item.content, item.contentEn, item.contentMs, item.contentZhTw),
          videoUrl: String(item.videoUrl ?? ''),
          attachmentUrl: String(item.attachmentUrl ?? ''),
          attachmentName: String(item.attachmentName ?? ''),
        };
      }),
      chapterCount: rawChapters.length,
    };
  });
}

export function requiredTrainingPassed(requiredCourses: Document[]): boolean {
  return requiredCourses.every((course) => course.completed === true && course.examPassed === true);
}

/** 写入单门课程的学习进度/考试结果，返回合并后的进度记录 */
export function saveCourseState(
  state: Document,
  courseId: string,
  patch: {
    progress?: number;
    completed?: boolean;
    examPassed?: boolean;
    watchedChapters?: number[];
    examAttempts?: Document[];
  },
): Document {
  const entries = records(state.courses);
  const index = entries.findIndex((entry) => String(entry.id) === courseId);
  const current = index >= 0 ? entries[index] : { id: courseId };
  const next = { ...current, ...patch };
  if (index >= 0) entries[index] = next;
  else entries.push(next);
  state.courses = entries;
  return next;
}
