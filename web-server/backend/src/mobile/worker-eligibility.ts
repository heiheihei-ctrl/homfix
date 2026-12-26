import { ConflictException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { orderServiceSkills } from '../common/utils/order-skills';
import { skillMatched } from '../common/utils/skills';
import { assertWorkerPayoutAccount } from './worker-payout-account.service';
import { loadCourses, requiredTrainingPassed } from './mobile-courses';
import { document } from './mobile.utils';
import { DESIGNER_ROLES, TECHNICIAN_ROLES } from '../technicians/worker-roles';

export async function assertNotBlacklisted(
  db: Pick<Prisma.TransactionClient, 'managementRecord'>, technicianId: number, phone: string,
) {
  const rows = await db.managementRecord.findMany({ where: { module: 'blacklist' } });
  const normalize = (value: unknown) => String(value ?? '').replace(/\D/g, '').replace(/^0/, '60');
  const digits = normalize(phone);
  if (rows.some(({ data }) => {
    const item = document(data);
    return (item.status ?? 'ACTIVE') === 'ACTIVE' && (item.type ?? 'TECHNICIAN') === 'TECHNICIAN' &&
      (String(item.technicianId) === String(technicianId) ||
       (digits && normalize(item.phone) === digits));
  })) throw new ConflictException('Account restricted by risk control.');
}

// Caller holds the order lock. Lock the account before the technician, as in training and account updates.
export async function eligibleWorker(
  db: Prisma.TransactionClient, order: Order, technicianId: number, expectedAccountId?: string,
) {
  await db.$queryRaw`SELECT id FROM mobile_accounts WHERE "technicianId" = ${technicianId} FOR UPDATE`;
  await db.$queryRaw`SELECT id FROM technicians WHERE id = ${technicianId} FOR UPDATE`;
  const account = await db.mobileAccount.findUnique({ where: { technicianId } });
  const worker = await db.technician.findUnique({ where: { id: technicianId } });
  const design = document(order.taskData).phase === 'design';
  if (!worker || worker.status !== 'AVAILABLE' || worker.city !== order.city ||
      !(design ? DESIGNER_ROLES : TECHNICIAN_ROLES).includes(worker.role) ||
      account?.kind !== 'worker' || account.blocked || (expectedAccountId && account.id !== expectedAccountId)) {
    throw new ConflictException('Worker unavailable for this task.');
  }
  await assertNotBlacklisted(db, technicianId, worker.phone);
  await assertWorkerPayoutAccount(db, account.id);
  const credential = await db.managementRecord.findFirst({
    where: { module: 'worker-credentials', data: { path: ['kind'], equals: 'real-name' },
      OR: [technicianId, String(technicianId)].map(value => ({ data: { path: ['technicianId'], equals: value } })),
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
  });
  if (document(credential?.data).status !== 'APPROVED') {
    throw new ConflictException({ code: 'worker_realname_required', message: 'Complete identity verification first.' });
  }
  if (!design) {
    if (!skillMatched(worker.skills, await orderServiceSkills(db, order))) {
      throw new ConflictException('Worker skills do not match.');
    }
    const required = (await loadCourses(db, account)).filter(course => course.type === 'required');
    if (!requiredTrainingPassed(required)) {
      throw new ConflictException({ code: 'training_required', message: 'Complete required training first.' });
    }
  }
  return worker;
}
