import { chineseDisplayText, document } from '../mobile/mobile.utils';

type SessionRecord = { id: string; data: unknown };

export function practicalSession(record: SessionRecord) {
  const data = document(record.data);
  const date = chineseDisplayText(data.date);
  const time = chineseDisplayText(data.time).match(/^(\d{2}:\d{2})(?:\s*[-–]\s*\d{2}:\d{2})?$/);
  const scheduled = /^\d{4}-\d{2}-\d{2}$/.test(date) && time ? date + ' ' + time[1] : '';
  const start = Date.parse(scheduled.replace(' ', 'T') + ':00+08:00');
  const examAt = scheduled && Number.isFinite(start) ? scheduled : '';
  return {
    id: record.id,
    name: chineseDisplayText(data.name) || date || record.id,
    date,
    examAt,
    centerId: chineseDisplayText(data.centerId),
    centerName: chineseDisplayText(data.centerName),
    open: String(data.status ?? 'OPEN') === 'OPEN',
  };
}

type PracticalSession = ReturnType<typeof practicalSession>;

export function resolvePracticalSession(
  sessions: PracticalSession[],
  reference: string,
  centerId?: string,
): PracticalSession | undefined {
  if (!reference) return undefined;
  const matchingCenter = (session: PracticalSession) =>
    !centerId || !session.centerId || session.centerId === centerId;
  const exact = sessions.find((session) => session.id === reference && matchingCenter(session));
  if (exact) return exact;
  const matches = sessions.filter((session) =>
    matchingCenter(session) && (session.name === reference || session.date === reference),
  );
  return matches.length === 1 ? matches[0] : undefined;
}
