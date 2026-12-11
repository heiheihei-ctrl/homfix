import { BadRequestException, ConflictException } from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { cleanArrivalPoint, readFixQuality } from './mobile-arrival-quality';
import { Document, document, json, records } from './mobile.utils';

const ARRIVAL_MODULE = 'mobile-arrival-location';
const LOCATION_LIFETIME_MS = 45_000;

function arrivalId(order: Order) {
  const assignee = document(order.taskData).assigneeId;
  return typeof assignee === 'number'
    ? `arrival-location-${order.id}-${assignee}`
    : 'arrival-location-' + order.id;
}

export function arrivalActive(order: Order) {
  const task = document(order.taskData);
  return Boolean(
    order.technicianId && order.status === 'PROCESSING' && task.status === 'doing' && !task.checkin,
  );
}

export function serviceAddress(house: Document) {
  return [house.addressLine, house.postcode, house.city, house.state].filter(Boolean).join(', ');
}

export function coordinates(value: Document) {
  const { latitude, longitude } = value;
  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    return null;
  return { latitude, longitude };
}

export function matchingOrderHouse(order: Pick<Order, 'address'>, accountState: unknown) {
  const houses = records(document(accountState).houses).filter(
    (house) => serviceAddress(house) === order.address,
  );
  return houses.length === 1 ? houses[0] : undefined;
}

export function orderDestination(order: Pick<Order, 'address' | 'mobileData'>, accountState: unknown) {
  const snapshot = coordinates(document(document(order.mobileData).serviceLocation));
  if (snapshot) return snapshot;
  return coordinates(matchingOrderHouse(order, accountState) ?? {});
}

export async function clearArrival(db: Prisma.TransactionClient, order: Order) {
  await db.managementRecord.deleteMany({
    where: { id: arrivalId(order), module: ARRIVAL_MODULE },
  });
}

export async function updateArrival(input: {
  db: Prisma.TransactionClient;
  order: Order;
  body: Document;
}) {
  const { db, order, body } = input;
  if (body.sharing === false) {
    await clearArrival(db, order);
    return { sharing: false };
  }
  if (!arrivalActive(order)) throw new ConflictException('Arrival sharing is unavailable.');
  const position = coordinates(body);
  if (!position) throw new BadRequestException('Valid coordinates are required.');
  const id = arrivalId(order);
  const now = Date.now();
  const record = await db.managementRecord.findUnique({ where: { id } });
  const previous = currentFix(record, order, now);
  const quality = readFixQuality(body, now);
  const sharing = previous !== null;

  if (!quality) return { sharing, accepted: false };
  const cleaned = previous
    ? cleanArrivalPoint({
        point: position,
        quality,
        previous: previous.position,
        previousData: previous.data,
        previousUpdatedAt: previous.updatedAt.getTime(),
      })
    : position;
  if (!cleaned) return { sharing, accepted: false };

  const data = json({ ...cleaned, ...quality, technicianId: order.technicianId });
  await db.managementRecord.upsert({
    where: { id },
    create: { id, module: ARRIVAL_MODULE, data },
    update: { data },
  });
  return { sharing: true, accepted: true };
}

type StoredArrival = { module: string; data: Prisma.JsonValue; updatedAt: Date };

function currentFix(record: StoredArrival | null, order: Order, now: number) {
  if (!record || record.module !== ARRIVAL_MODULE) return null;
  const data = document(record.data);
  const position = coordinates(data);
  const remainingMs = LOCATION_LIFETIME_MS - (now - record.updatedAt.getTime());
  if (!position || data.technicianId !== order.technicianId || remainingMs <= 0) return null;
  return { position, data, remainingMs, updatedAt: record.updatedAt };
}

export async function readArrival(db: Prisma.TransactionClient, order: Order) {
  if (!arrivalActive(order)) return { active: false, position: null };
  const record = await db.managementRecord.findUnique({ where: { id: arrivalId(order) } });
  const fix = currentFix(record, order, Date.now());
  if (!fix) return { active: true, position: null };
  return {
    active: true,
    position: fix.position,
    updatedAt: fix.updatedAt.toISOString(),
    remainingMs: fix.remainingMs,
  };
}
