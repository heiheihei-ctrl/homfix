import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import {
  BusinessCentersService,
  type BusinessCenterOverview,
  type BusinessCenterView,
} from './business-centers.service';
import { CreateBusinessCenterDto, UpdateBusinessCenterDto } from './dto/business-center.dto';

@Controller('business-centers')
export class BusinessCentersController {
  constructor(private readonly service: BusinessCentersService) {}

  /** 业务中心首页概览（业务中心账号看自己的中心） */
  @Get('overview')
  @Roles(Role.admin, Role.manager, Role.branch)
  overview(@CurrentUser() user: AuthenticatedUser): Promise<BusinessCenterOverview> {
    return this.service.overview(user.businessCenterId);
  }

  @Get()
  @Roles(Role.admin, Role.manager)
  list(): Promise<BusinessCenterView[]> {
    return this.service.list();
  }

  /** 新增业务中心（编码自动生成） */
  @Post()
  @Roles(Role.admin)
  create(@Body() dto: CreateBusinessCenterDto): Promise<BusinessCenterView> {
    return this.service.create(dto);
  }

  /** 重置该业务中心登录账号的密码（默认规则：账号 + 123456） */
  @Post(':id/reset-password')
  @Roles(Role.admin)
  resetPassword(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ username: string; password: string }> {
    return this.service.resetPassword(id);
  }

  /** 开关店 / 调整平台管理费比例 */
  @Patch(':id')
  @Roles(Role.admin)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBusinessCenterDto,
  ): Promise<BusinessCenterView> {
    return this.service.update(id, dto);
  }
}
