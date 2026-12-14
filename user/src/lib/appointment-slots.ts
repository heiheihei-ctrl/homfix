import { nextDays, startOfDayIso } from './format';

export const TIME_SLOTS = [
  { key: 'morning', timeKey: 'booking.morningTime', hour: 9 },
  { key: 'afternoon', timeKey: 'booking.afternoonTime', hour: 13 },
  { key: 'evening', timeKey: 'booking.eveningTime', hour: 18 },
] as const;

export function validReworkTime(appointmentAt: string, warrantyUntil?: string, now = Date.now()) {
  const start = Date.parse(appointmentAt);
  if (!(start > now && start <= Date.parse(warrantyUntil ?? ''))) return false;
  const hour = (new Date(start).getUTCHours() + 8) % 24;
  return start % 3_600_000 === 0 && TIME_SLOTS.some((slot) => slot.hour === hour);
}

/** One week at a time, in the same UTC+8 time zone as new bookings. */
export function reworkWeek(warrantyUntil: string | undefined, week: number, now: number) {
  const start = new Date(now + week * 7 * 86_400_000);
  const days = nextDays(8, start)
    .map((date) => ({
      date,
      slots: TIME_SLOTS.map(({ hour }) => startOfDayIso(date, hour)).filter((slot) =>
        validReworkTime(slot, warrantyUntil, now),
      ),
    }));
  return {
    available: days.slice(0, 7).filter((day) => day.slots.length > 0),
    hasNext: days[7].slots.length > 0,
  };
}
