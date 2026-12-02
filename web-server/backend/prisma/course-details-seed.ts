import { Prisma, type PrismaClient } from '@prisma/client';
import { COURSE_DETAILS } from './course-details';
import { ELECTIVE_COURSES } from './elective-courses';

/**
 * 把重点课程的章节学习内容与题库写入 management_records（module = courses）。
 * 按课程编号幂等更新，不会影响其它课程。
 */
export async function applyCourseDetails(
  prisma: PrismaClient,
): Promise<{ updated: number; missing: string[] }> {
  const missing: string[] = [];
  let updated = 0;
  for (const detail of COURSE_DETAILS) {
    const row = await prisma.managementRecord.findFirst({
      where: { module: 'courses', data: { path: ['code'], equals: detail.code } },
    });
    if (!row) {
      missing.push(detail.code);
      continue;
    }
    const data = (row.data ?? {}) as Record<string, unknown>;
    const seed = ELECTIVE_COURSES.find((course) => course.code === detail.code);
    const previous = Array.isArray(data.chapters) ? data.chapters : [];
    const chapters = detail.chapters.map((chapter) => {
      const old = previous.find(
        (entry) =>
          entry !== null &&
          typeof entry === 'object' &&
          String((entry as Record<string, unknown>).name ?? '') === chapter.name,
      ) as Record<string, unknown> | undefined;
      return {
        name: chapter.name,
        content: chapter.content,
        contentEn: chapter.contentEn,
        contentMs: chapter.contentMs,
        videoUrl: String(old?.videoUrl ?? ''),
        attachmentUrl: String(old?.attachmentUrl ?? ''),
        attachmentName: String(old?.attachmentName ?? ''),
      };
    });
    await prisma.managementRecord.update({
      where: { id: row.id },
      data: {
        data: {
          ...data,
          chapters,
          chapterEn: seed?.chapterEn ?? chapters.map((chapter) => chapter.name),
          chapterMs: seed?.chapterMs ?? chapters.map((chapter) => chapter.name),
          exam: detail.exam,
        } as unknown as Prisma.InputJsonValue,
      },
    });
    updated += 1;
  }
  return { updated, missing };
}
