// The two-digit year has no century. 2000–2099 tests all possible month/day
// combinations, including February 29 when the two-digit year is 00.
const DATE_CHECK_CENTURY = 2000;
const MYKAD_LENGTH = 12;
// JPN state and country codes, including code 82 for unknown state.
const BIRTHPLACE_CODES = /^(?:0[1-9]|1[0-6]|2[1-9]|[3-5][0-9]|6[0-8]|7[124-9]|8[2-9]|9[0-389])$/;
const MYKAD_INPUT = /^(?:\d{12}|\d{6}-\d{2}-\d{4})$/;

export function parseMyKad(value: string) {
  const entered = value.trim();
  if (!MYKAD_INPUT.test(entered)) return null;
  const number = entered.replace(/-/g, '');
  if (!BIRTHPLACE_CODES.test(number.slice(6, 8))) return null;

  const year = DATE_CHECK_CENTURY + Number(number.slice(0, 2));
  const month = Number(number.slice(2, 4));
  const day = Number(number.slice(4, 6));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;

  const gender = Number(number[MYKAD_LENGTH - 1]) % 2 === 0 ? 'female' : 'male';
  return { number, gender } as const;
}
