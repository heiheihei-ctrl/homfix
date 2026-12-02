import { Prisma, PrismaClient } from '@prisma/client';
import { ELECTIVE_COURSES } from './elective-courses';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const existing = await prisma.managementRecord.findMany({ where: { module: 'courses' } });
  const codes = new Set(
    existing
      .map((row) => (row.data as Record<string, unknown> | null)?.code)
      .filter((code): code is string => typeof code === 'string'),
  );
  let created = 0;
  for (const course of ELECTIVE_COURSES) {
    if (codes.has(course.code)) continue;
    await prisma.managementRecord.create({
      data: { module: 'courses', data: course as unknown as Prisma.InputJsonValue },
    });
    created += 1;
  }
  console.log(`✓ 选修课写入完成：新增 ${created} 门，已存在 ${ELECTIVE_COURSES.length - created} 门`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
