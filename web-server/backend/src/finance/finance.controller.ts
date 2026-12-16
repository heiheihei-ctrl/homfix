import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { Roles } from '../common/decorators/roles.decorator';
import { QueryPaymentDto, SettleTechnicianDto } from './dto/finance.dto';
import { FinanceService } from './finance.service';

/** 财务中心：仅 admin / manager / finance 可访问 */
@Controller('finance')
@Roles(Role.admin, Role.manager, Role.finance)
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('overview')
  overview(): ReturnType<FinanceService['overview']> {
    return this.financeService.overview();
  }

  @Get('payments')
  payments(@Query() query: QueryPaymentDto): ReturnType<FinanceService['payments']> {
    return this.financeService.payments(query);
  }

  @Get('settlements')
  settlements(): ReturnType<FinanceService['settlements']> {
    return this.financeService.settlements();
  }

  @Post('settlements/settle')
  settle(@Body() body: SettleTechnicianDto, @CurrentUser() user: AuthenticatedUser): ReturnType<FinanceService['settleTechnician']> {
    return this.financeService.settleTechnician(body.technicianId, user, body.expectedPayable);
  }

  @Get('statements')
  statements(): ReturnType<FinanceService['statements']> {
    return this.financeService.statements();
  }
}
