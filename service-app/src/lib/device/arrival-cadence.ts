import type { ArrivalFix } from './arrival-location';

const DEGREES_TO_METERS = 111_195;
const RADIANS_PER_DEGREE = Math.PI / 180;
const MOVEMENT_THRESHOLD_M = 20;
const MOVING_SPEED_MPS = 1.5;
export const STATIONARY_UPLOAD_INTERVAL_MS = 20_000;

export function isMoving(fix: ArrivalFix, previous?: ArrivalFix) {
  if (!previous || (fix.speed ?? 0) >= MOVING_SPEED_MPS) return true;
  const latitude = (previous.latitude + fix.latitude) / 2;
  const north = (fix.latitude - previous.latitude) * DEGREES_TO_METERS;
  const longitude = ((fix.longitude - previous.longitude + 540) % 360) - 180;
  const east = longitude * DEGREES_TO_METERS * Math.cos(latitude * RADIANS_PER_DEGREE);
  return Math.hypot(north, east) >= MOVEMENT_THRESHOLD_M;
}
