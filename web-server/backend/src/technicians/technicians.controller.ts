import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { scopeCity, type AuthenticatedUser } from '../common/types/authenticated-user';
import type { PageResult } from '../common/dto/pagination.dto';
import {
  AuditTechnicianDto,
  CreateTechnicianDto,
  QueryTechnicianDto,
  UpdateTechnicianDto,
  UpdateTechnicianStatusDto,
} from './dto/technician.dto';
import { TechniciansService, type TechnicianView } from './technicians.service';

@Controller('technicians')
export class TechniciansController {
  constructor(private readonly techniciansService: TechniciansService) {}

  @Get()
  @Roles(Role.admin, Role.manager, Role.finance, Role.staff)
  list(@Query() query: QueryTechnicianDto): Promise<PageResult<TechnicianView>> {
    return this.techniciansService.list(query);
  }

  /** 新增设计师 / 技师档案 */
  @Post()
  @Roles(Role.admin, Role.manager)
  create(@Body() dto: CreateTechnicianDto): Promise<TechnicianView> {
    return this.techniciansService.create(dto);
  }

  /** GET /api/technicians/available?city=Penang&skills=空调,电工 可派单师傅（匹配全部所需技能） */
  @Get('available')
  available(
    @Query('city') city: string | undefined,
    @Query('skills') skills: string | string[] | undefined,
    @Query('role') role: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ): ReturnType<TechniciansService['available']> {
    return this.techniciansService.available(scopeCity(user) ?? city, skills, role);
  }

  @Get('credit-rules')
  @Roles(Role.admin, Role.manager)
  creditRules() {
    return this.techniciansService.creditSettings();
  }

  @Patch('credit-rules')
  @Roles(Role.admin, Role.manager)
  saveCreditRules(@Body() input: unknown) {
    return this.techniciansService.saveCreditSettings(input);
  }

  @Get(':id/credit')
  @Roles(Role.admin, Role.manager)
  credit(@Param('id', ParseIntPipe) id: number) {
    return this.techniciansService.credit(id);
  }

  @Post(':id/credit')
  @Roles(Role.admin, Role.manager)
  adjustCredit(
    @Param('id', ParseIntPipe) id: number,
    @Body() input: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.techniciansService.adjustCredit(id, input, user.username);
  }

  @Get(':id')
  @Roles(Role.admin, Role.manager)
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.techniciansService.detail(id);
  }

  @Get(':id/credential-photo/:source/:key/:index')
  @Roles(Role.admin, Role.manager)
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  credentialPhoto(
    @Param('id', ParseIntPipe) technicianId: number,
    @Param('source') source: string,
    @Param('key') key: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    return this.techniciansService.credentialPhoto({ technicianId, source, key, index });
  }

  /** 入驻审核 */
  @Patch(':id/audit')
  @Roles(Role.admin, Role.manager)
  audit(@Param('id', ParseIntPipe) id: number, @Body() dto: AuditTechnicianDto): Promise<TechnicianView> {
    return this.techniciansService.audit(id, dto);
  }

  /** 启用 / 停用 */
  @Patch(':id/status')
  @Roles(Role.admin, Role.manager)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTechnicianStatusDto,
  ): Promise<TechnicianView> {
    return this.techniciansService.updateStatus(id, dto);
  }

  /** 编辑服务者档案 */
  @Patch(':id')
  @Roles(Role.admin, Role.manager)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTechnicianDto,
  ): Promise<TechnicianView> {
    return this.techniciansService.update(id, dto);
  }

  /** 删除服务者档案 */
  @Delete(':id')
  @Roles(Role.admin, Role.manager)
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ id: number }> {
    return this.techniciansService.remove(id);
  }
}
