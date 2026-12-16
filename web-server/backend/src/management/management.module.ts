import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { WithdrawalReviewService } from './withdrawal-review.service';
import { ManagementController } from './management.controller';
import { ManagementService } from './management.service';
import { AfterSalesService } from './after-sales.service';
import { AssurePayClient } from '../mobile/assure-pay-client';

@Module({
  imports: [UsersModule],
  controllers: [ManagementController],
  providers: [WithdrawalReviewService, ManagementService, AfterSalesService, AssurePayClient],
  exports: [AfterSalesService],
})
export class ManagementModule {}
