import { createHash } from 'node:crypto';

import translations from './cidb-translations.json';

type Data = Record<string, unknown>;

interface Phrases {
  en: string;
  ms: string;
  'zh-TW': string;
}

interface CourseTranslations {
  lessons: Record<string, Phrases & { source: string; titleZhTw: string }>;
  questions: Record<string, { source: string; prompt: Phrases; options: Phrases[] }>;
}

const catalog: Record<string, CourseTranslations> = translations;

function document(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function chinese(value: unknown): string {
  if (typeof value === 'string') return value;
  const localized = document(value);
  return String(localized['zh-CN'] ?? localized.zh ?? '');
}

function translation(current: unknown, source: string, fallback: string): string {
  return typeof current === 'string' && current.trim() && current.trim() !== source.trim()
    ? current
    : fallback;
}

function localized(value: unknown, phrases: Phrases): Data {
  const source = chinese(value);
  const old = document(value);
  return {
    ...old,
    zh: source,
    'zh-CN': source,
    'zh-TW': translation(old['zh-TW'], source, phrases['zh-TW']),
    en: translation(old.en, source, phrases.en),
    ms: translation(old.ms, source, phrases.ms),
  };
}

export function localizeCidbCourse(code: string, chapters: Data[], exam: Data) {
  const course = catalog[code];
  if (!course) return { chapters, exam };

  const translatedChapters = chapters.map((chapter) => {
    const lesson = course.lessons[String(chapter.name)];
    const source = String(chapter.content ?? '');
    if (!lesson || sha256(source) !== lesson.source) return chapter;
    return {
      ...chapter,
      contentEn: translation(chapter.contentEn, source, lesson.en),
      contentMs: translation(chapter.contentMs, source, lesson.ms),
      contentZhTw: translation(chapter.contentZhTw, source, lesson['zh-TW']),
      titleZhTw: translation(chapter.titleZhTw, String(chapter.name), lesson.titleZhTw),
    };
  });

  if (!Array.isArray(exam.questions)) return { chapters: translatedChapters, exam };

  const questions = exam.questions.map((entry: unknown) => {
    const question = document(entry);
    const item = course.questions[String(question.id)];
    const options: unknown[] = Array.isArray(question.options) ? question.options : [];
    const aligned = [question.prompt, ...options].map(chinese);
    if (!item || sha256(JSON.stringify(aligned)) !== item.source) return entry;

    return {
      ...question,
      prompt: localized(question.prompt, item.prompt),
      options: options.map((option, index) => localized(option, item.options[index])),
    };
  });

  return { chapters: translatedChapters, exam: { ...exam, questions } };
}
