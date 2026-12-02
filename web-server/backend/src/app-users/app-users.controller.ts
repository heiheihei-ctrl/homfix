import { Body, Controller, Delete, Get, Param, Patch, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import type { PageResult } from '../common/dto/pagination.dto';
import { AppUsersService, type AppUserView } from './app-users.service';
import { QueryAppUserDto, UpdateAppUserDto } from './dto/app-user.dto';

/** App 注册用户管理：仅超级管理员 */
@Controller('app-users')
@Roles(Role.admin)
export class AppUsersController {
  constructor(private readonly service: AppUsersService) {}

  @Get()
  list(@Query() query: QueryAppUserDto): Promise<PageResult<AppUserView>> {
    return this.service.list(query);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateAppUserDto): Promise<AppUserView> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string): Promise<{ id: string }> {
    return this.service.remove(id);
  }
}
