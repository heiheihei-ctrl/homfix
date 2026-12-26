import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthModule } from '../auth/auth.module';
import { ConfigService } from '@nestjs/config';
import { ManagementModule } from '../management/management.module';
import { OrdersModule } from '../orders/orders.module';
import { AssurePayClient } from './assure-pay-client';
import { PaymentCallbackController } from './payment-callback.controller';
import { MobileAutoDispatchService } from './mobile-auto-dispatch.service';
import { MobileAutoDispatchController } from './mobile-auto-dispatch.controller';
import { MobileAndroidPush } from './mobile-android-push';
import { MobileAuthService } from './mobile-auth.service';
import { MobileController } from './mobile.controller';
import { MobileCatalogService } from './mobile-catalog.service';
import { CatalogCache } from './catalog-cache';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MobileOrdersService } from './mobile-orders.service';
import { WorkerPayoutAccountService } from './worker-payout-account.service';
import { MobileWorkerService } from './mobile-worker.service';
import { MobilePersonalService } from './mobile-personal.service';
import { MobileLearningService } from './mobile-learning.service';
import { MobileDiagnosisService } from './mobile-diagnosis.service';

@Module({
  imports: [
    ManagementModule,
    OrdersModule,
    AuthModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [MobileController, PaymentCallbackController, MobileAutoDispatchController],
  providers: [
    CatalogCache,
    { provide: APP_INTERCEPTOR, useExisting: CatalogCache },
    AssurePayClient,
    MobileAuthService,
    MobileAndroidPush,
    MobileCatalogService,
    MobileOrdersService,
    MobileWorkerService,
    WorkerPayoutAccountService,
    MobileAutoDispatchService,
    MobilePersonalService,
    MobileLearningService,
    MobileDiagnosisService,
  ],
})
export class MobileModule {}
