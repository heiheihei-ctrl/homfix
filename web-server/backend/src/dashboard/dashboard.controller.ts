import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import type {
  DashboardStatsDto,
  DashboardTodoDto,
  DashboardTrendDto,
  RegionDistributionDto,
} from './dto/dashboard-stats.dto';
import { Roles } from '../common/decorators/roles.decorator';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /** 工作台三个核心指标：GET /api/dashboard/stats */
  @Get('stats')
  @Roles(Role.admin, Role.manager, Role.finance, Role.staff)
  getStats(): Promise<DashboardStatsDto> {
    return this.dashboardService.getStats();
  }

  /** 客户与项目分布（地图数据）：GET /api/dashboard/regions */
  @Get('regions')
  @Roles(Role.admin, Role.manager, Role.finance)
  getRegions(): Promise<RegionDistributionDto[]> {
    return this.dashboardService.getRegions();
  }

  /** 近 7 天趋势：GET /api/dashboard/trend */
  @Get('trend')
  @Roles(Role.admin, Role.manager, Role.finance, Role.staff)
  getTrend(): Promise<DashboardTrendDto[]> {
    return this.dashboardService.getTrend();
  }

  /** 待办与最新订单：GET /api/dashboard/todo */
  @Get('todo')
  @Roles(Role.admin, Role.manager, Role.finance, Role.staff)
  getTodo(): Promise<DashboardTodoDto> {
    return this.dashboardService.getTodo();
  }

  /** 每日快照历史：GET /api/dashboard/history?days=7 */
  @Get('history')
  @Roles(Role.admin, Role.manager, Role.finance)
  getHistory(@Query('days') days?: string): ReturnType<DashboardService['getHistory']> {
    return this.dashboardService.getHistory(days ? Number(days) : 7);
  }
}
