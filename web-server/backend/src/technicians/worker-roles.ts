import type { WorkerRole } from '@prisma/client';

type MobileWorkerRole = 'tech' | 'designer';

export function workerIdentity(role?: WorkerRole): { role: MobileWorkerRole; roles: MobileWorkerRole[] } {
  if (role === 'DESIGNER') return { role: 'designer', roles: ['designer'] };
  return { role: 'tech', roles: role === 'BOTH' ? ['tech', 'designer'] : ['tech'] };
}
