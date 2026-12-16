type CoverageCenter = { id: string; city: string };
type CoverageAddress = { city?: unknown; state?: unknown; countryCode?: unknown };

// The nationwide center uses its own dispatch and branch access scope.
export const MALAYSIA_NATIONWIDE = '马来西亚全国';
const MALAYSIAN_REGIONS = new Set([
  'johor',
  'kedah',
  'kelantan',
  'melaka',
  'negeri sembilan',
  'pahang',
  'penang',
  'perak',
  'perlis',
  'sabah',
  'sarawak',
  'selangor',
  'terengganu',
  'kuala lumpur',
  'labuan',
  'putrajaya',
]);

const MALAYSIAN_CITY_ALIASES: ReadonlyMap<string, string> = new Map([
  ['kl', 'kuala lumpur'],
  ['wp kuala lumpur', 'kuala lumpur'],
  ['wilayah persekutuan kuala lumpur', 'kuala lumpur'],
  ['吉隆坡', 'kuala lumpur'],
  ['吉隆坡市', 'kuala lumpur'],
  ['八打灵再也', 'petaling jaya'],
  ['八打靈再也', 'petaling jaya'],
  ['莎阿南', 'shah alam'],
  ['pulau pinang', 'penang'],
  ['georgetown', 'george town'],
  ['乔治市', 'george town'],
  ['喬治市', 'george town'],
  ['槟城', 'penang'],
  ['檳城', 'penang'],
  ['怡保', 'ipoh'],
  ['新山', 'johor bahru'],
  ['malacca', 'melaka'],
  ['马六甲', 'melaka'],
  ['馬六甲', 'melaka'],
  ['芙蓉', 'seremban'],
]);

const MALAYSIAN_CITIES = new Set(MALAYSIAN_CITY_ALIASES.values());

function coverageCity(value: unknown): string {
  if (typeof value !== 'string') return '';
  const city = value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  return MALAYSIAN_CITY_ALIASES.get(city) ?? city;
}

function containsCity(configured: unknown, city: string) {
  const area = coverageCity(configured);
  // The Penang center is explicitly based in and configured to cover George Town.
  return area === city || (area === 'penang' && city === 'george town');
}

export function serviceCenterConfigured(serviceCities: readonly string[], centerCity: string) {
  const city = coverageCity(centerCity);
  return Boolean(city && serviceCities.some((configured) => coverageCity(configured) === city));
}

export function bookingCenter<T extends CoverageCenter>(input: {
  address: CoverageAddress;
  centers: readonly T[];
  serviceCities: readonly string[];
  preferredId: unknown;
}): T | undefined {
  const { address, centers, serviceCities, preferredId } = input;
  const city = coverageCity(address.city);
  if (!city || city === MALAYSIA_NATIONWIDE) return undefined;
  if (address.countryCode && address.countryCode !== 'MY' && MALAYSIAN_CITIES.has(city)) {
    return undefined;
  }

  const matches = centers.filter(
    (center) =>
      containsCity(center.city, city) && serviceCenterConfigured(serviceCities, center.city),
  );
  if (matches.length) return matches.find((center) => center.id === preferredId) ?? matches[0];

  // Some saved addresses predate countryCode. Never infer MY from an unknown city alone.
  const malaysia = address.countryCode
    ? address.countryCode === 'MY'
    : MALAYSIAN_CITIES.has(city) || MALAYSIAN_REGIONS.has(coverageCity(address.state));
  if (!malaysia || !serviceCenterConfigured(serviceCities, MALAYSIA_NATIONWIDE)) return undefined;
  return centers.find((center) => center.city === MALAYSIA_NATIONWIDE);
}
