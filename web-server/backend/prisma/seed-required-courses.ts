import { PrismaClient } from '@prisma/client';
import { seedRequiredCourses } from './required-courses';

const prisma = new PrismaClient();
seedRequiredCourses(prisma)
  .then((created) => console.log(JSON.stringify({ created })))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
