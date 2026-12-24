import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import type { ReviewWithdrawalDto } from './management.dto';
import { document } from '../mobile/mobile.utils';
import { recordTechnicianReminder } from './message-reminder-events';

@Injectable()
export class WithdrawalReviewService {
  constructor(private readonly prisma: PrismaService) {}

  async review(id: string, input: ReviewWithdrawalDto, user: AuthenticatedUser) {
    const review = {
      status: input.status,
      reviewer: user.username,
      reviewerId: user.id,
      reviewedAt: new Date().toISOString(),
      reviewNote: input.note?.trim() ?? '',
    };
    await this.prisma.$transaction(async (db) => {
      const [record] = await db.$queryRaw<Array<{ data: unknown }>>`
        UPDATE management_records
        SET data = data || ${JSON.stringify(review)}::jsonb, "updatedAt" = CURRENT_TIMESTAMP
        WHERE module = 'withdrawals' AND id = ${id} AND data->>'status' = 'PENDING'
        RETURNING data
      `;
      if (!record) throw new ConflictException('提现记录已审核或不存在，请刷新后查看');
      const { technicianId, amount } = document(record.data);
      if (typeof technicianId !== 'number') return;
      const account = await db.mobileAccount.findUnique({ where: { technicianId }, select: { id: true } });
      if (account) {
        await recordTechnicianReminder(db, account.id, {
          id,
          triggerNode: 'TECH_WITHDRAW_APPROVED',
          occurredAt: new Date(review.reviewedAt),
          details: { amount, status: review.status },
        });
      }
    });
    return { id, ...review };
  }
}
