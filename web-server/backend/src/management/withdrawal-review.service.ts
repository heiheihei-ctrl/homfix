import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import type { ReviewWithdrawalDto } from './management.dto';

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
    const affected = await this.prisma.$executeRaw`
      UPDATE management_records
      SET data = data || ${JSON.stringify(review)}::jsonb, "updatedAt" = CURRENT_TIMESTAMP
      WHERE module = 'withdrawals' AND id = ${id} AND data->>'status' = 'PENDING'
    `;
    if (!affected) throw new ConflictException('提现记录已审核或不存在，请刷新后查看');
    return { id, ...review };
  }
}
