import { API_BASE_URL } from '@/lib/api/client';
import type { Coordinates } from '@/lib/device/location';

export const ARRIVAL_MAP_HEIGHT = 220;
const EARTH_AXIS = 6378245;
const ECCENTRICITY_SQUARED = 0.006693421622965943;

export interface ArrivalMapProps {
  position: Coordinates;
  label: string;
  destination: Coordinates | null | undefined;
}

// Device fixes are WGS84, while the Amap embedded basemap uses GCJ-02.
export function toAmapCoordinates(point: Coordinates): Coordinates {
  const { latitude, longitude } = point;
  if (longitude < 72.004 || longitude > 137.8347 || latitude < 0.8293 || latitude > 55.8271) {
    return point;
  }

  const x = longitude - 105;
  const y = latitude - 35;
  const correction = ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  const latitudeOffset =
    -100 +
    2 * x +
    3 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x)) +
    correction +
    ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y * Math.PI) / 3)) * 2) / 3 +
    ((160 * Math.sin((y * Math.PI) / 12) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
  const longitudeOffset =
    300 +
    x +
    2 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x)) +
    correction +
    ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x * Math.PI) / 3)) * 2) / 3 +
    ((150 * Math.sin((x * Math.PI) / 12) + 300 * Math.sin((x * Math.PI) / 30)) * 2) / 3;
  const radians = (latitude * Math.PI) / 180;
  const curvature = 1 - ECCENTRICITY_SQUARED * Math.sin(radians) ** 2;
  const sqrtCurvature = Math.sqrt(curvature);
  return {
    latitude:
      latitude +
      (latitudeOffset * 180 * curvature * sqrtCurvature) /
        (EARTH_AXIS * (1 - ECCENTRICITY_SQUARED) * Math.PI),
    longitude:
      longitude +
      (longitudeOffset * 180 * sqrtCurvature) / (EARTH_AXIS * Math.cos(radians) * Math.PI),
  };
}

function mapPoint(point: Coordinates) {
  const { longitude, latitude } = toAmapCoordinates(point);
  return [longitude, latitude];
}

export function arrivalMapMessage({ position, destination }: ArrivalMapProps) {
  return {
    type: 'homfix-arrival-points',
    technician: mapPoint(position),
    destination: destination ? mapPoint(destination) : null,
  };
}

export function arrivalMapPage() {
  const configured = __DEV__ ? process.env.EXPO_PUBLIC_API_URL?.trim() : undefined;
  const api = new URL(configured || API_BASE_URL, 'http://localhost:5173');
  if (__DEV__ && api.port === '3000') api.port = '5173';
  return new URL('/arrival-map.html', api.origin);
}
