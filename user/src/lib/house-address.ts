import type { House } from '@/types';

export const houseCountries = ['MY', 'CN'] as const;
export type HouseCountry = NonNullable<House['countryCode']>;

export const addressRules = {
  MY: { region: 'malaysiaRegion', postalLength: 5, postalRequired: true },
  CN: { region: 'chinaRegion', postalLength: 6, postalRequired: false },
  SG: { region: undefined, postalLength: 6, postalRequired: true },
} as const;

export const malaysiaRegions = [
  'Johor',
  'Kedah',
  'Kelantan',
  'Melaka',
  'Negeri Sembilan',
  'Pahang',
  'Penang',
  'Perak',
  'Perlis',
  'Sabah',
  'Sarawak',
  'Selangor',
  'Terengganu',
  'Kuala Lumpur',
  'Labuan',
  'Putrajaya',
] as const;

export function houseCountry(house?: House): HouseCountry {
  if (house?.countryCode) return house.countryCode;
  const region = [house?.state, house?.city].join(' ');
  if (/singapore|新加坡/i.test(region)) return 'SG';
  if (
    /省|自治区|自治區|北京市|上海市|天津市|重[庆慶]市|guangdong|shenzhen|beijing|shanghai|浙江|[广廣][东東]|[广廣]州|深圳|北京|上海|天津|[广廣]西/.test(
      region.toLowerCase(),
    )
  ) {
    return 'CN';
  }
  return 'MY';
}

export function fixedHouseCity(country: HouseCountry, state: string) {
  if (country === 'SG') return 'Singapore';
  if (country !== 'MY') return undefined;
  // Older addresses may store the federal territory prefix.
  if (/^(?:(?:WP |Wilayah Persekutuan )?Kuala Lumpur|吉隆坡)$/i.test(state.trim())) {
    return 'Kuala Lumpur';
  }
}

export function postalCodeIsValid(country: HouseCountry, postcode: string) {
  const rule = addressRules[country];
  return postcode
    ? /^\d+$/.test(postcode) && postcode.length === rule.postalLength
    : !rule.postalRequired;
}
