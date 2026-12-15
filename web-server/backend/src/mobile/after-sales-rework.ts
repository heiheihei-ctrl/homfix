import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { orderForWorker, serviceTeamIds } from './construction-team';
import { pushOrderNotification } from './mobile-notification';
import { document, type Document, json, records } from './mobile.utils';

export function originalTechnician(order: Order) {
  const task = document(order.taskData);
  if (!order.technicianId || task.phase === 'design' || task.phase === 'survey' ||
      task.status === 'rejected') return null;
  const assigned = orderForWorker(order, order.technicianId);
  const technicianIds = serviceTeamIds(order);
  const names = technicianIds.map(id => orderForWorker(order, id)?.technicianName).filter(Boolean);
  return assigned && {
    technicianId: order.technicianId, technicianName: names.join('、') || order.technicianName,
    technicianIds,
  };
}

export async function originalWorker(db: Prisma.TransactionClient, order: Order) {
  const technician = originalTechnician(order);
  if (!technician) throw new BadRequestException('该订单没有可派单的原维修技师');
  const workerIds: string[] = [];
  for (const id of technician.technicianIds) {
    const [worker, profile] = await Promise.all([
      db.mobileAccount.findUnique({
        where: { technicianId: id }, select: { id: true, kind: true, blocked: true },
      }),
      db.technician.findUnique({
        where: { id }, select: { role: true, status: true },
      }),
    ]);
    if (!worker || worker.blocked || worker.kind !== 'worker' || !profile || profile.role === 'DESIGNER' ||
        !['AVAILABLE', 'BUSY'].includes(profile.status)) {
      throw new BadRequestException('原技师账号暂不可用，请核实后重试');
    }
    workerIds.push(worker.id);
  }
  return { technician, workerIds };
}

// The app books 09:00, 13:00 and 18:00 in UTC+8. Use instants on the
// server so a different server time zone cannot shift the warranty boundary.
export function validVisit(at: number, warrantyUntil: unknown, now = Date.now()) {
  if (!(at > now && at <= Date.parse(String(warrantyUntil)))) return false;
  return [1, 5, 10].includes(new Date(at).getUTCHours()) && at % 3600000 === 0;
}

export function hasVisitSlot(until: unknown, now = Date.now()) {
  const day = Math.floor(now / 86400000) * 86400000;
  return [1, 5, 10, 25].some((hour) => validVisit(day + hour * 3600000, until, now));
}

export async function scheduleRework(
  db: Prisma.TransactionClient, order: Order, details: Document, payload: Document,
) {
  const claim = document(details.afterSale);
  if (!['PROCESSING', 'COMPLETED'].includes(order.status) || !['after_sale', 'completed'].includes(String(details.state)) ||
      claim.status !== 'PROCESSING' || claim.decision !== 'REWORK' ||
      claim.reworkStatus !== 'AWAITING_APPOINTMENT' || claim.appointmentAt ||
      !claim.ticketId || payload.ticketId !== claim.ticketId ||
      claim.technicianId !== order.technicianId) {
    throw new ConflictException('This warranty visit is not awaiting an appointment.');
  }
  const at = typeof payload.appointmentAt === 'string' ? Date.parse(payload.appointmentAt) : NaN;
  if (!validVisit(at, details.warrantyUntil)) {
    throw new BadRequestException('Choose an available future appointment within the warranty period.');
  }
  const ticket = await db.managementRecord.findFirst({
    where: { module: 'after-sales', id: String(claim.ticketId) },
  });
  const data = document(ticket?.data);
  if (!ticket || data.orderNo !== order.orderNo || data.decision !== 'REWORK' ||
      data.status !== 'PROCESSING' || data.reworkStatus !== claim.reworkStatus ||
      data.technicianId !== order.technicianId) {
    throw new ConflictException('The after-sales ticket has changed.');
  }
  const { workerIds, technician } = await originalWorker(db, order);
  const scheduledAt = new Date().toISOString();
  const visit = { ...technician, reworkStatus: 'SCHEDULED', appointmentAt: new Date(at).toISOString(), scheduledAt };
  details.afterSale = { ...claim, ...visit };
  await db.managementRecord.update({
    where: { id: ticket.id, updatedAt: ticket.updatedAt },
    data: { data: json({
      ...data, ...visit, stage: 3,
      timeline: [...records(data.timeline), { at: scheduledAt, node: '返工预约', note: visit.appointmentAt }],
    }) },
  });
  for (const workerId of workerIds.sort()) {
    await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${workerId} FOR UPDATE`;
    await pushOrderNotification(workerId, {
      code: 'auto_dispatched', orderNo: order.orderNo,
      params: { taskId: `rework-${order.id}-${ticket.id}` },
      title: 'Warranty visit scheduled', body: order.serviceName,
    }, db);
  }
}
