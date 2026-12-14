import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { pushOrderNotification } from './mobile-notification';
import { storeImages } from './mobile-uploads';
import { document, type Document, json, records, strings, text } from './mobile.utils';

// A warranty visit belongs to a specific ticket. Never reuse a previous visit's
// task URL for a second claim on the same order.
export function reworkOrderId(id: string) {
  const match = /^rework-(\d+)-[a-zA-Z0-9_-]+$/.exec(id);
  const orderId = Number(match?.[1]);
  return Number.isSafeInteger(orderId) && orderId > 0 && orderId <= 2147483647 ? orderId : null;
}

// Called only with the original worker's assigned view of the order.
export function reworkTask(order: Order, skills: string[]): Document | null {
  const details = document(order.mobileData);
  const claim = document(details.afterSale);
  if (claim.decision !== 'REWORK' || !claim.ticketId || !order.technicianId ||
      claim.technicianId !== order.technicianId || !claim.appointmentAt ||
      !['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'].includes(String(claim.reworkStatus))) return null;

  const active = ['PROCESSING', 'COMPLETED'].includes(order.status) && claim.status === 'PROCESSING';
  const status = active ? (claim.reworkStatus === 'COMPLETED' ? 'waiting_confirm' : 'doing')
    : claim.status === 'RESOLVED' ? 'done' : 'cancelled';
  const checkin = document(claim.reworkCheckin);
  const completion = document(claim.reworkCompletion);
  const before = strings(checkin.photos);
  const after = strings(completion.photos);
  const oldPart = strings(completion.oldPartPhotos);
  return {
    id: `rework-${order.id}-${claim.ticketId}`,
    ticketId: claim.ticketId,
    orderId: order.orderNo, orderType: details.type ?? 'repair', orderState: details.state,
    title: text(order.serviceName), kind: 'repair', warrantyRework: true,
    customerName: order.customerName, address: order.address, phone: order.phone,
    scheduledAt: claim.appointmentAt, status, requiredSkills: skills.map(text),
    acceptanceIssue: { reason: String(claim.reason ?? ''), photos: strings(claim.photos) },
    checkin: checkin.at ? { at: checkin.at, photoCount: before.length } : undefined,
    completedAt: completion.at, workNote: completion.note ? text(String(completion.note)) : undefined,
    photos: { before, during: [], after, oldPart },
    auxMaterials: [], additions: [], designFiles: [], surveyReportSubmitted: false,
    logs: [
      { id: 'complete', at: completion.at, text: text('complete'), type: 'success' },
      { id: 'checkin', at: checkin.at, text: text('checkin'), type: 'info' },
      { id: 'scheduled', at: claim.scheduledAt, text: text('rework_scheduled'), type: 'info' },
    ].filter((log) => log.at),
  };
}

/** Called under the same order row lock as customer cancellation and resolution. */
export async function recordRework(
  db: Prisma.TransactionClient, order: Order, id: string, body: Document, skills: string[],
) {
  const task = reworkTask(order, skills);
  if (!task || task.id !== id) throw new NotFoundException('Task not found.');
  const mobile = document(order.mobileData);
  const claim = document(mobile.afterSale);
  const checkingIn = body.action === 'checkin';
  if (task.status !== 'doing' || (!checkingIn && body.action !== 'complete') ||
      claim.reworkStatus !== (checkingIn ? 'SCHEDULED' : 'IN_PROGRESS')) {
    throw new ConflictException('This action is unavailable for the warranty visit.');
  }
  const ticket = await db.managementRecord.findFirst({
    where: { id: String(claim.ticketId), module: 'after-sales' },
  });
  const data = document(ticket?.data);
  if (!ticket || data.orderNo !== order.orderNo || data.status !== 'PROCESSING' ||
      data.decision !== 'REWORK' || data.technicianId !== order.technicianId ||
      data.reworkStatus !== claim.reworkStatus) {
    throw new ConflictException('The after-sales ticket has changed. Refresh the task.');
  }
  const payload = document(body.payload);
  const photos = strings(payload.photos).filter((uri) => uri.trim());
  if (!photos.length) throw new BadRequestException('A photo of the warranty visit is required.');
  const at = new Date().toISOString();
  const folder = `orders/${order.orderNo}/rework/${ticket.id}`;
  const evidence = { at, photos: await storeImages(photos, folder) };
  const change = checkingIn
    ? { reworkStatus: 'IN_PROGRESS', reworkCheckin: evidence }
    : {
      reworkStatus: 'COMPLETED',
      reworkCompletion: {
        ...evidence,
        oldPartPhotos: await storeImages(strings(payload.oldPartPhotos), folder),
        note: typeof payload.note === 'string' ? payload.note.trim() : '',
      },
    };
  const note = checkingIn ? '技师已上门返工' : '技师已提交返工结果，等待用户确认';
  const log = { id: randomUUID(), time: at, actor: order.technicianName, text: text(note), type: 'info' };
  await db.managementRecord.update({
    where: { id: ticket.id, updatedAt: ticket.updatedAt },
    data: { data: json({
      ...data, ...change, stage: checkingIn ? 3 : 4,
      timeline: [...records(data.timeline), { at, node: checkingIn ? '上门返修' : '用户复验', note }],
    }) },
  });
  // Only write the ticket and its evidence. Original work, fees and settlement
  // snapshots belong to the completed job and must remain unchanged.
  const updated = await db.order.update({
    where: { id: order.id },
    data: { mobileData: json({
      ...mobile, afterSale: { ...claim, ...change }, logs: [log, ...records(mobile.logs)],
    }) },
  });
  if (!checkingIn && order.customerId) {
    await pushOrderNotification(order.customerId, {
      code: 'rework_completed', title: '返修待验收',
      body: '请在售后工单查看返修结果并复验。', orderNo: order.orderNo, params: { ticketId: ticket.id },
    }, db);
  }
  return reworkTask({ ...order, mobileData: updated.mobileData }, skills)!;
}
