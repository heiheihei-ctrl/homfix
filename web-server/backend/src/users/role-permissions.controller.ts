import { Body, Controller, Get, Param, ParseEnumPipe, Put } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsArray, IsEnum, IsString } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolePermissionsService, type RoleMenus } from './role-permissions.service';

class UpdateRoleMenusDto {
  @IsArray()
  @IsString({ each: true })
  menus!: string[];
}

/** 角色可见菜单：所有登录角色可读，仅超级管理员可修改。 */
@Controller('role-permissions')
@Roles(Role.admin, Role.manager, Role.finance, Role.staff, Role.branch)
export class RolePermissionsController {
  constructor(private readonly service: RolePermissionsService) {}

  @Get()
  list(): Promise<RoleMenus[]> {
    return this.service.list();
  }

  @Put(':role')
  @Roles(Role.admin)
  save(@Param('role', new ParseEnumPipe(Role)) role: Role, @Body() dto: UpdateRoleMenusDto): Promise<RoleMenus> {
    return this.service.save(role, dto.menus);
  }
}
