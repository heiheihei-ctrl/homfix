import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Order } from '@prisma/client';
import { coordinates, matchingOrderHouse, orderDestination } from './mobile-arrival';
import { document, records, type Document } from './mobile.utils';

type Coordinates = NonNullable<ReturnType<typeof coordinates>>;
const AMAP_GEOCODE_URL = 'https://restapi.amap.com/v3/geocode/geo';
const logger = new Logger('AmapAddressSearch');
const REQUEST_TIMEOUT_MS = 2500;
const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1000;
const ADDRESS_LEVELS = new Set(['兴趣点', '门牌号', '门址', '单元号', '楼层', '房间', '住宅区']);
const MAINLAND_REGION = /(?:^|[，,])\s*(?:中国|(?:北京|天津|上海|重庆)市|[\p{Script=Han}]{2,8}省|(?:内蒙古|广西壮族|西藏|宁夏回族|新疆维吾尔)自治区)\s*(?=[，,]|$)/u;
const cache = new Map<string, { expires: number; result: Promise<Coordinates | null> }>();

const EARTH_AXIS = 6378245;
const ECCENTRICITY_SQUARED = 0.006693421622965943;

// Device fixes are WGS84, while the Amap embedded basemap uses GCJ-02.
function toAmapCoordinates(point: Coordinates): Coordinates {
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


function toDeviceCoordinates(point: Coordinates): Coordinates {
  // Invert the same GCJ-02 correction the client applies when displaying a device fix.
  let estimate = point;
  for (let attempt = 0; attempt < 3; attempt++) {
    const projected = toAmapCoordinates(estimate);
    estimate = {
      latitude: estimate.latitude + point.latitude - projected.latitude,
      longitude: estimate.longitude + point.longitude - projected.longitude,
    };
  }
  return estimate;
}

function parseAmapLocation(value: unknown) {
  if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(value)) return null;
  const [longitude, latitude] = value.split(',').map(Number);
  const point = coordinates({ latitude, longitude });
  return point ? toDeviceCoordinates(point) : null;
}

export async function suggestChinaAddresses(query: Document) {
  const keywords = typeof query.keywords === 'string' ? query.keywords.trim() : '';
  const city = typeof query.city === 'string' ? query.city.trim() : '';
  if (!city || city.length > 40 || keywords.length < 2 || keywords.length > 80) return [];

  const key = process.env.AMAP_WEBSERVICE_KEY?.trim();
  if (!key) {
    logger.warn('AMAP_WEBSERVICE_KEY is not configured.');
    throw new ServiceUnavailableException('Address search is unavailable.');
  }

  const url = new URL('https://restapi.amap.com/v3/assistant/inputtips');
  url.search = new URLSearchParams({ key, keywords, city, citylimit: 'true', datatype: 'poi' }).toString();
  let result: Document | undefined;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (response.ok) result = document(await response.json());
    else logger.warn(`Amap input tips returned HTTP ${response.status}.`);
  } catch {
    logger.warn('Amap input tips request failed or returned invalid JSON.');
  }
  if (!result) throw new ServiceUnavailableException('Address search is unavailable.');
  if (result.status !== '1') {
    const code = String(result.infocode ?? '');
    logger.warn(`Amap input tips failed with code ${/^\d{5}$/.test(code) ? code : 'unknown'}.`);
    throw new ServiceUnavailableException('Address search is unavailable.');
  }

  return records(result.tips).flatMap((tip) => {
    const point = parseAmapLocation(tip.location);
    const name = typeof tip.name === 'string' ? tip.name.trim() : '';
    const address = typeof tip.address === 'string' ? tip.address.trim() : '';
    const district = typeof tip.district === 'string' ? tip.district.trim() : '';
    if (!point || !name) return [];
    return [{ name, address, district, ...point }];
  }).slice(0, 6);
}

async function requestCoordinates(key: string, address: string, city: string) {
  const url = new URL(AMAP_GEOCODE_URL);
  url.search = new URLSearchParams({ key, address, city }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) return null;
    const result = document(await response.json());
    const [match, ...otherMatches] = records(result.geocodes);
    if (
      result.status !== '1' || !match || otherMatches.length ||
      !ADDRESS_LEVELS.has(String(match.level))
    ) return null;
    return parseAmapLocation(match.location);
  } catch {
    return null;
  }
}

export async function geocodeChinaAddress(address: string, house?: Document) {
  const key = process.env.AMAP_WEBSERVICE_KEY?.trim();
  if (!key || !address.trim()) return null;
  const country = String(house?.countryCode ?? '').toUpperCase();
  if (country ? country !== 'CN' : !MAINLAND_REGION.test(address)) return null;
  const street = String(house?.streetAddress ?? '').trim();
  const city = String(house?.city ?? '').trim();
  const query = street ? [house?.state, city, street].filter(Boolean).join('') : address;
  const cacheKey = JSON.stringify([city, query]);
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > now) return cached.result;

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const entry = {
    expires: now + FAILURE_TTL_MS,
    result: requestCoordinates(key, query, city),
  };
  cache.set(cacheKey, entry);
  void entry.result.then((point) => {
    if (point) entry.expires = Date.now() + SUCCESS_TTL_MS;
  });
  return entry.result;
}

export async function resolveOrderDestination(order: Pick<Order, 'address' | 'mobileData'>, state: unknown) {
  const saved = orderDestination(order, state);
  if (saved) return saved;
  const house = matchingOrderHouse(order, state);
  const countryCode = document(order.mobileData).serviceCountryCode;
  return geocodeChinaAddress(order.address, house ?? (countryCode ? { countryCode } : undefined));
}
