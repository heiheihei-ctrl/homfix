import { PrismaClient } from '@prisma/client';

import { applyCidbCurriculum } from './cidb-curriculum';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

applyCidbCurriculum(prisma, apply)
  .then((result) => console.log(JSON.stringify({ apply, ...result })))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
