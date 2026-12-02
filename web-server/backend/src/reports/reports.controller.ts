import { Controller, Get } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { ReportsService, type LeadsReport, type RevenueReport } from './reports.service';

@Controller('reports')
@Roles(Role.admin, Role.manager, Role.finance)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('leads')
  leads(): Promise<LeadsReport> {
    return this.reportsService.leads();
  }

  @Get('revenue')
  revenue(): Promise<RevenueReport> {
    return this.reportsService.revenue();
  }
}
