import type { WorkerRole } from '@prisma/client';

type MobileWorkerRole = 'tech' | 'designer' | 'manager';

export function workerIdentity(role?: WorkerRole): { role: MobileWorkerRole; roles: MobileWorkerRole[] } {
  const roles: MobileWorkerRole[] = [];
  if (role === 'TECHNICIAN' || role === 'BOTH' || role === 'TECHNICIAN_PM' || role === 'ALL') roles.push('tech');
  if (role === 'DESIGNER' || role === 'BOTH' || role === 'DESIGNER_PM' || role === 'ALL') roles.push('designer');
  if (role === 'PROJECT_MANAGER' || role === 'TECHNICIAN_PM' || role === 'DESIGNER_PM' || role === 'ALL') roles.push('manager');
  return { role: roles[0] ?? 'tech', roles: roles.length ? roles : ['tech'] };
}

export const TECHNICIAN_ROLES: WorkerRole[] = ['TECHNICIAN', 'BOTH', 'TECHNICIAN_PM', 'ALL'];
export const DESIGNER_ROLES: WorkerRole[] = ['DESIGNER', 'BOTH', 'DESIGNER_PM', 'ALL'];
export const MANAGER_ROLES: WorkerRole[] = ['PROJECT_MANAGER', 'TECHNICIAN_PM', 'DESIGNER_PM', 'ALL'];
