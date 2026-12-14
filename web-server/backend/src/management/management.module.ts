import { Module } from '@nestjs/common';
import { ManagementController } from './management.controller';
import { ManagementService } from './management.service';
import { AfterSalesService } from './after-sales.service';
import { AssurePayClient } from '../mobile/assure-pay-client';

@Module({
  controllers: [ManagementController],
  providers: [ManagementService, AfterSalesService, AssurePayClient],
  exports: [AfterSalesService],
})
export class ManagementModule {}
