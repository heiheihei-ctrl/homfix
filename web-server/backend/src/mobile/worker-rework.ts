import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { orderForWorker, serviceTeamIds } from './construction-team';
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

// Older open tickets have only the lead's evidence. Do not reopen finished visits.
function visitsFor(order: Order, claim: Document): Record<string, Document> {
  const team = serviceTeamIds(order);
  const ids = Array.isArray(claim.technicianIds) ? claim.technicianIds :
    claim.status === 'PROCESSING' && claim.reworkStatus !== 'COMPLETED' ? team : [claim.technicianId];
  const saved = document(claim.reworkVisits);
  const visits: Record<string, Document> = {};
  for (const id of team) {
    if (!ids.includes(id)) continue;
    visits[id] = saved[id] ? document(saved[id]) : id === claim.technicianId
      ? { reworkCheckin: claim.reworkCheckin, reworkCompletion: claim.reworkCompletion } : {};
  }
  return visits;
}

export function reworkTask(order: Order, skills: string[], technicianId = order.technicianId): Document | null {
  if (!technicianId) return null;
  const details = document(order.mobileData);
  const claim = document(details.afterSale);
  if (claim.decision !== 'REWORK' || !claim.ticketId || !order.technicianId ||
      claim.technicianId !== order.technicianId || !claim.appointmentAt ||
      !['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'].includes(String(claim.reworkStatus))) return null;

  const visit = visitsFor(order, claim)[technicianId];
  if (!visit) return null;
  const active = ['PROCESSING', 'COMPLETED'].includes(order.status) && claim.status === 'PROCESSING';
  const status = active ? (visit.reworkCompletion ? 'waiting_confirm' : 'doing')
    : claim.status === 'RESOLVED' ? 'done' : 'cancelled';
  const checkin = document(visit.reworkCheckin);
  const completion = document(visit.reworkCompletion);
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
  db: Prisma.TransactionClient, order: Order, id: string, body: Document, skills: string[], technicianId: number,
) {
  const task = reworkTask(order, skills, technicianId);
  if (!task || task.id !== id) throw new NotFoundException('Task not found.');
  const mobile = document(order.mobileData);
  const claim = document(mobile.afterSale);
  const checkingIn = body.action === 'checkin';
  if (task.status !== 'doing' || (!checkingIn && body.action !== 'complete') ||
      Boolean(task.checkin) === checkingIn) {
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
  const files = await storeImages([...photos, ...checkingIn ? [] : strings(payload.oldPartPhotos)], folder);
  const evidence = { at, photos: files.slice(0, photos.length) };
  const visits = visitsFor(order, claim);
  const update = checkingIn
    ? { reworkCheckin: { ...evidence, location: payload.location } }
    : {
      reworkCompletion: {
        ...evidence,
        oldPartPhotos: files.slice(photos.length),
        note: typeof payload.note === 'string' ? payload.note.trim() : '',
      },
    };
  visits[technicianId] = { ...visits[technicianId], ...update };
  const members = Object.values(visits);
  const finished = members.every(member => member.reworkCompletion);
  const checkins = members.map(member => document(member.reworkCheckin)).filter(entry => entry.at);
  const results = members.map(member => document(member.reworkCompletion));
  const change = {
    technicianIds: Object.keys(visits).map(Number), reworkVisits: visits,
    reworkStatus: finished ? 'COMPLETED' : 'IN_PROGRESS',
    reworkCheckin: { at: claim.reworkCheckin ? document(claim.reworkCheckin).at : at,
      photos: checkins.flatMap(entry => strings(entry.photos)) },
    reworkCompletion: finished ? {
      at, photos: results.flatMap(entry => strings(entry.photos)),
      oldPartPhotos: results.flatMap(entry => strings(entry.oldPartPhotos)),
      note: results.map(entry => entry.note).filter(Boolean).join('\n'),
    } : undefined,
  };
  const actor = orderForWorker(order, technicianId)?.technicianName;
  const note = checkingIn ? '技师已上门返工' : finished ? '技师已提交返工结果，等待用户确认' : '技师已提交返工结果，等待其他技师完成';
  const log = { id: randomUUID(), time: at, actor, text: text(note), type: 'info' };
  await db.managementRecord.update({
    where: { id: ticket.id, updatedAt: ticket.updatedAt },
    data: { data: json({
      ...data, ...change, stage: finished ? 4 : 3,
      timeline: [...records(data.timeline), { at, node: finished ? '用户复验' : '上门返修', actor, note }],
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
  if (finished && order.customerId) {
    await pushOrderNotification(order.customerId, {
      code: 'rework_completed', title: '返修待验收',
      body: '请在售后工单查看返修结果并复验。', orderNo: order.orderNo, params: { ticketId: ticket.id },
    }, db);
  }
  return reworkTask({ ...order, mobileData: updated.mobileData }, skills, technicianId)!;
}
