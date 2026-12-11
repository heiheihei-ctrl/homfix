import { ConflictException } from '@nestjs/common';
import type { MobileAccount, Prisma } from '@prisma/client';

import { coordinates } from './mobile-arrival';
import { document } from './mobile.utils';

export const DISPATCH_LOCATION_MODULE = 'worker-dispatch-location';
export const DISPATCH_LOCATION_TTL_MS = 2 * 60_000;
export const dispatchLocationId = (technicianId: number) => DISPATCH_LOCATION_MODULE + '-' + technicianId;

type Point = NonNullable<ReturnType<typeof coordinates>>;

export function dispatchDistanceKm(first: Point, second: Point) {
  const radians = Math.PI / 180;
  const latitude = (second.latitude - first.latitude) * radians;
  const longitude = (second.longitude - first.longitude) * radians;
  const haversine = Math.sin(latitude / 2) ** 2 +
    Math.cos(first.latitude * radians) * Math.cos(second.latitude * radians) *
    Math.sin(longitude / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export async function recentDispatchLocation(
  db: Pick<Prisma.TransactionClient, 'managementRecord'>,
  technicianId: number,
) {
  const row = await db.managementRecord.findUnique({ where: { id: dispatchLocationId(technicianId) } });
  return row?.module === DISPATCH_LOCATION_MODULE &&
    Date.now() - row.updatedAt.getTime() <= DISPATCH_LOCATION_TTL_MS
    ? coordinates(document(row.data))
    : null;
}

export async function assertRecentDispatchLocation(
  db: Pick<Prisma.TransactionClient, 'managementRecord'>,
  account: MobileAccount,
) {
  if (!account.technicianId || !(await recentDispatchLocation(db, account.technicianId))) {
    throw new ConflictException({
      code: 'worker_location_required',
      message: 'Enable location services and allow location access before accepting a job.',
    });
  }
}
