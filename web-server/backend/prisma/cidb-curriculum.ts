import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { Prisma, type PrismaClient } from '@prisma/client';

import finishes from './cidb-finishes.json';
import mechanical from './cidb-mechanical.json';
import utilities from './cidb-utilities.json';
import { localizeCidbCourse } from './cidb-localization';
import { COURSE_DETAILS } from './course-details';
import { ELECTIVE_COURSES } from './elective-courses';

interface Lesson {
  name: string;
  content: string;
  question: string[];
}

interface CourseLessons {
  code: string;
  chapters: Lesson[];
  scenario: string[];
}

type Data = Record<string, unknown>;

const CURRICULUM: CourseLessons[] = [...utilities, ...mechanical, ...finishes];
const QLASSIC = 'https://smart.cidb.gov.my/en-GB/program/qlassic';
const SHASSIC = 'https://www.cidb.gov.my/eng/safety-and-health-shassic/';
const CIDB_TRADES =
  'https://www.cidb.gov.my/wp-content/uploads/2023/09/LAMPIRAN-1-SENARAI-TRED-PROGRAM-LATIHAN-PLB.pdf';
const FURNITURE_NOSS = 'https://www.myspike.my/index.php?id=368&r=umum-noss%2Findex-cp';
const INTERNAL_MATERIAL = 'Homfix 内部学习与测验，参考公开资料编写。';
const PASS_SCORE = 80;
const SCORES_PER_EXAM = 100;

function document(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
}

function nonempty(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function verifyQuestion(question: string[], label: string): void {
  if (question.length !== 5 || !question.every(nonempty) || new Set(question.slice(1)).size !== 4) {
    throw new Error(`题目格式无效：${label}`);
  }
}

function validateCurriculum(): void {
  const codes = [...CURRICULUM, ...COURSE_DETAILS].map((course) => course.code);
  if (codes.length !== ELECTIVE_COURSES.length || new Set(codes).size !== codes.length) {
    throw new Error('教材课程数量或编号重复');
  }
  for (const course of ELECTIVE_COURSES) {
    const detail = CURRICULUM.find((entry) => entry.code === course.code);
    const chapters =
      detail?.chapters ?? COURSE_DETAILS.find((entry) => entry.code === course.code)?.chapters;
    if (
      !chapters ||
      !isDeepStrictEqual(
        chapters.map((chapter) => chapter.name),
        course.chapters,
      )
    ) {
      throw new Error(`章节和课程目录不一致：${course.code}`);
    }
    if (!detail) continue;
    for (const chapter of detail.chapters) {
      if (chapter.content.trim().length < 100 || !/https:\/\//.test(chapter.content)) {
        throw new Error(`章节正文或来源不足：${course.code} ${chapter.name}`);
      }
      verifyQuestion(chapter.question, `${course.code} ${chapter.name}`);
    }
    verifyQuestion(detail.scenario, `${course.code} 综合情境题`);
  }
}

function buildExam(course: CourseLessons): Data {
  const questions = [...course.chapters.map((chapter) => chapter.question), course.scenario];
  return {
    passScore: PASS_SCORE,
    questions: questions.map(([prompt, correct, ...options], index) => {
      const id = `${course.code}-Q${index + 1}`;
      const answerIndex = createHash('sha256').update(id).digest()[0] % (options.length + 1);
      options.splice(answerIndex, 0, correct);
      return {
        id,
        prompt,
        options,
        answerIndex,
        score: SCORES_PER_EXAM / questions.length,
      };
    }),
  };
}

function existingCourseSources(code: string): string {
  const references = [
    `CIDB QLASSIC（施工成品质量） ${QLASSIC}`,
    `CIDB SHASSIC（施工安全管理） ${SHASSIC}`,
  ];
  if (code === 'L02')
    references.push(`JPK MySPIKE 家具组装安装与质量控制（RB-050-3:2012） ${FURNITURE_NOSS}`);
  return [INTERNAL_MATERIAL, ...references].join('\n');
}

function lessonAttribution(code: string, content: string): string {
  if (content.includes('cidb.gov.my')) return INTERNAL_MATERIAL;
  if (code === 'I01' || code === 'A01' || code === 'A02') {
    return `${INTERNAL_MATERIAL}\nCIDB 培训工种目录（ACV2/ACV3 对应空调与机械通风安装，设备细节按各型号资料） ${CIDB_TRADES}`;
  }
  return `${INTERNAL_MATERIAL}\nCIDB SHASSIC（仅参考施工安全管理思路，设备操作以适用监管与制造商资料为准） ${SHASSIC}`;
}

function updateCourse(data: Data, code: string): Data {
  const lessons = CURRICULUM.find((course) => course.code === code);
  const existingDetail = COURSE_DETAILS.find((course) => course.code === code);
  const curriculum = lessons ?? existingDetail;
  if (!curriculum) throw new Error(`缺少课程教材：${code}`);

  const currentChapters = Array.isArray(data.chapters) ? data.chapters : [];
  const chapterNames = currentChapters.map((entry) =>
    typeof entry === 'string' ? entry : document(entry).name,
  );
  if (
    !isDeepStrictEqual(
      chapterNames,
      curriculum.chapters.map((chapter) => chapter.name),
    )
  ) {
    throw new Error(`后台章节和教材不一致：${code}`);
  }

  const chapters = curriculum.chapters.map((chapter, index) => {
    const old = document(currentChapters[index]);
    const previous = nonempty(old.content) ? String(old.content) : chapter.content;
    const content = previous
      .split(/\r?\n+(?=(?:参考资料|延伸阅读|资料出处)(?:[：:]?\s*(?:\r?\n|$))|Homfix 内部学习与测验，参考公开资料编写。)/, 1)[0]
      .trimEnd();
    return { ...chapterTranslations(chapter), ...old, name: chapter.name, content };
  });
  const chapterReferences = { ...document(data.chapterReferences) };
  curriculum.chapters.forEach((chapter) => {
    if (nonempty(chapterReferences[chapter.name])) return;
    const references = chapter.content
      .split(/\r?\n+(?:参考资料|延伸阅读|资料出处)[：:]?\s*\r?\n/, 2)[1];
    const attribution = existingDetail
      ? existingCourseSources(code)
      : lessonAttribution(code, references ?? '');
    chapterReferences[chapter.name] = [references?.trim(), attribution].filter(Boolean).join('\n\n');
  });

  const currentExam = document(data.exam);
  const exam =
    Array.isArray(currentExam.questions) && currentExam.questions.length > 0
      ? currentExam
      : lessons
        ? buildExam(lessons)
        : existingDetail?.exam;
  if (!exam) throw new Error(`缺少课程题库：${code}`);

  return { ...data, ...localizeCidbCourse(code, chapters, exam), chapterReferences };
}

function chapterTranslations(
  chapter: Lesson | (typeof COURSE_DETAILS)[number]['chapters'][number],
): Data {
  return 'contentEn' in chapter
    ? { contentEn: chapter.contentEn, contentMs: chapter.contentMs }
    : {};
}

export async function applyCidbCurriculum(prisma: PrismaClient, apply: boolean) {
  validateCurriculum();
  return prisma.$transaction(
    async (transaction) => {
      const records = await transaction.managementRecord.findMany({ where: { module: 'courses' } });
      const updates = ELECTIVE_COURSES.map(({ code }) => {
        const matches = records.filter((row) => document(row.data).code === code);
        if (matches.length !== 1) throw new Error(`后台课程编号缺失或重复：${code}`);
        const [row] = matches;
        const current = document(row.data);
        return { id: row.id, current, updated: updateCourse(current, code) };
      });

      const changed = updates.filter(
        ({ current, updated }) => !isDeepStrictEqual(current, updated),
      );
      if (apply) {
        for (const course of changed) {
          await transaction.managementRecord.update({
            where: { id: course.id },
            data: { data: course.updated as Prisma.InputJsonValue },
          });
        }
      }
      return { courses: updates.length, changed: changed.length };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30_000 },
  );
}
