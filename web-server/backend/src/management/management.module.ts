import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { WithdrawalReviewService } from './withdrawal-review.service';
import { ManagementController } from './management.controller';
import { ManagementService } from './management.service';
import { AfterSalesService } from './after-sales.service';
import { AssurePayClient } from '../mobile/assure-pay-client';
import { MembershipCardsController } from './membership-cards.controller';
import { MembershipCardsService } from './membership-cards.service';
import { MessageRemindersController } from './message-reminders.controller';
import { MessageRemindersService } from './message-reminders.service';

@Module({
  imports: [UsersModule],
  controllers: [ManagementController, MembershipCardsController, MessageRemindersController],
  providers: [MembershipCardsService, MessageRemindersService, WithdrawalReviewService, ManagementService, AfterSalesService, AssurePayClient],
  exports: [AfterSalesService, MembershipCardsService, MessageRemindersService],
})
export class ManagementModule {}