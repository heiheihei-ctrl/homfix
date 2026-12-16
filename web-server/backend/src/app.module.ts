import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { validateSecurityConfig } from './auth/security-config';
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PrismaModule } from './prisma/prisma.module';
import { OrdersModule } from './orders/orders.module';
import { ServicesModule } from './services/services.module';
import { TechniciansModule } from './technicians/technicians.module';
import { FinanceModule } from './finance/finance.module';
import { ReportsModule } from './reports/reports.module';
import { UsersModule } from './users/users.module';
import { BusinessCentersModule } from './business-centers/business-centers.module';
import { HealthController } from './health.controller';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { MobileModule } from './mobile/mobile.module';
import { ManagementModule } from './management/management.module';
import { AppContentModule } from './app-content/app-content.module';
import { AppUsersModule } from './app-users/app-users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateSecurityConfig, envFilePath: ['.env.local', '.env'] }),
    PrismaModule,
    AuthModule,
    MobileModule,
    ManagementModule,
    AppContentModule,
    DashboardModule,
    OrdersModule,
    ServicesModule,
    TechniciansModule,
    FinanceModule,
    ReportsModule,
    UsersModule,
    BusinessCentersModule,
    AppUsersModule,
  ],
  controllers: [HealthController],
  providers: [
    // 全局开启鉴权，公开接口用 @Public() 放行
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // 全局角色校验，接口用 @Roles(...) 声明要求
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
