import { Document } from './mobile.utils';

const MAX_ACCURACY_M = 120;
const MAX_FIX_AGE_MS = 15_000;
const MAX_TRAVEL_SPEED_MPS = 45;
const MIN_DRIFT_ALLOWANCE_M = 25;
const STATIONARY_DRIFT_M = 8;
const EARTH_RADIUS_M = 6_371_000;
const RAD = Math.PI / 180;

export interface ArrivalPoint {
  latitude: number;
  longitude: number;
}

export function readFixQuality(body: Document, now: number) {
  const accuracy = body.accuracy;
  const age = body.fixAgeMs ?? 0;
  if (
    (accuracy != null &&
      (typeof accuracy !== 'number' ||
        !Number.isFinite(accuracy) ||
        accuracy < 0 ||
        accuracy > MAX_ACCURACY_M)) ||
    typeof age !== 'number' ||
    !Number.isFinite(age) ||
    age < 0 ||
    age > MAX_FIX_AGE_MS
  )
    return null;

  return { accuracy: accuracy ?? null, observedAt: now - age };
}

function distanceMeters(from: ArrivalPoint, to: ArrivalPoint) {
  const latitude = Math.sin(((to.latitude - from.latitude) * RAD) / 2);
  const longitude = Math.sin(((to.longitude - from.longitude) * RAD) / 2);
  const arc =
    latitude ** 2 + Math.cos(from.latitude * RAD) * Math.cos(to.latitude * RAD) * longitude ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export function cleanArrivalPoint(input: {
  point: ArrivalPoint;
  quality: NonNullable<ReturnType<typeof readFixQuality>>;
  previous: ArrivalPoint;
  previousData: Document;
  previousUpdatedAt: number;
}) {
  const { point, quality, previous, previousData, previousUpdatedAt } = input;
  const previousTime =
    typeof previousData.observedAt === 'number' ? previousData.observedAt : previousUpdatedAt;
  const elapsedSeconds = (quality.observedAt - previousTime) / 1000;
  if (elapsedSeconds <= 0) return null;

  const displacement = distanceMeters(previous, point);
  const priorAccuracy = typeof previousData.accuracy === 'number' ? previousData.accuracy : 0;
  const allowance = Math.max(MIN_DRIFT_ALLOWANCE_M, priorAccuracy, quality.accuracy ?? 0);
  if (displacement > elapsedSeconds * MAX_TRAVEL_SPEED_MPS + allowance) return null;
  return displacement < STATIONARY_DRIFT_M ? previous : point;
}
