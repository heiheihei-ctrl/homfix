import type { ManagementRecord } from '@/api/modules';

export type CourseRecord = ManagementRecord;

export interface CourseChapter {
  name: string;
  content?: string;
  contentEn?: string;
  contentMs?: string;
  videoUrl?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

export interface CourseQuestion {
  id: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  score: number;
}

export interface CourseExam {
  passScore: number;
  questions: CourseQuestion[];
}

export function asDoc(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** 后端 LocalizedText / 纯文本统一转成后台展示用的简体中文 */
export function readText(value: unknown): string {
  if (typeof value === 'string') return value;
  const doc = asDoc(value);
  return String(doc['zh-CN'] ?? doc.zh ?? doc.en ?? '');
}

export function numberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** 兼容旧的字符串章节与新的「章节名称 + 视频 + 附件」结构 */
export function normalizeChapters(value: unknown): CourseChapter[] {
  return asArray(value).map((entry) => {
    if (typeof entry === 'string') return { name: entry };
    const item = asDoc(entry);
    return {
      name: readText(item.name),
      content: readText(item.content),
      contentEn: String(item.contentEn ?? ''),
      contentMs: String(item.contentMs ?? ''),
      videoUrl: String(item.videoUrl ?? ''),
      attachmentUrl: String(item.attachmentUrl ?? ''),
      attachmentName: String(item.attachmentName ?? ''),
    };
  });
}

export function readExam(value: unknown): CourseExam {
  const exam = asDoc(value);
  return {
    passScore: numberValue(exam.passScore, 80),
    questions: asArray(exam.questions).map((entry, index) => {
      const item = asDoc(entry);
      return {
        id: String(item.id ?? `Q${index + 1}`),
        prompt: readText(item.prompt),
        options: asArray(item.options).map((option) => readText(option)),
        answerIndex: numberValue(item.answerIndex, 0),
        score: numberValue(item.score, 10),
      };
    }),
  };
}

export function questionTotal(questions: CourseQuestion[]): number {
  return questions.reduce((sum, question) => sum + numberValue(question.score), 0);
}

export function courseChapterCount(record: CourseRecord): number {
  return asArray(record.chapters).length;
}

export function courseQuestionCount(record: CourseRecord): number {
  return readExam(record.exam).questions.length;
}
