import type { MobileAccount, Prisma } from '@prisma/client';

import { practicalStage } from '../management/practical-review';
import { practicalSession, resolvePracticalSession } from '../management/practical-sessions';
import { chineseDisplayText, document, records, type Document } from './mobile.utils';

export async function reviewedPracticalApplications(
  database: Pick<Prisma.TransactionClient, 'managementRecord'>,
  account: Pick<MobileAccount, 'state'>,
): Promise<Document[]> {
  const applications = records(document(account.state).certApplications);
  if (!applications.length) return applications;

  const rows = await database.managementRecord.findMany({
    where: {
      module: 'cert-applications',
      OR: [
        { id: { in: applications.map((item) => String(item.id ?? '')) } },
        ...[...new Set(applications.map((item) => chineseDisplayText(item.phone)).filter(Boolean))]
          .map((phone) => ({ data: { path: ['phone'], equals: phone } })),
      ],
    },
  });
  const byId = new Map(rows.map((row) => [row.id, document(row.data)]));
  const byLegacyKey = new Map([...byId.values()].map((data) =>
    [JSON.stringify([data.courseId, data.phone, data.createdAt]), data] as const,
  ));
  const needsSessionLookup = applications.some((item) => Boolean(item.sessionId));
  const sessions = needsSessionLookup
    ? (await database.managementRecord.findMany({ where: { module: 'cert-sessions' } })).map(practicalSession)
    : [];
  return applications.map((item) => {
    const review = byId.get(String(item.id))
      ?? byLegacyKey.get(JSON.stringify([item.courseId, item.phone, item.createdAt]));
    const examAt = resolvePracticalSession(
      sessions, String(item.sessionId ?? ''), String(item.centerId ?? ''),
    )?.examAt || undefined;
    return {
      ...item,
      status: review?.status ?? item.status,
      examAt,
      certNumber: review?.certNumber,
      practicalStage: practicalStage({ ...item, ...review, examAt }),
    };
  });
}
