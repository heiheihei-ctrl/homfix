import { PrismaClient } from '@prisma/client';
import { applyCourseDetails } from './course-details-seed';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const result = await applyCourseDetails(prisma);
  console.log(
    `✓ 重点课程内容与题库：更新 ${result.updated} 门${
      result.missing.length ? `，未找到 ${result.missing.join(', ')}` : ''
    }`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
