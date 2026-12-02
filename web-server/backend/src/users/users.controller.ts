import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import type { PageResult } from '../common/dto/pagination.dto';
import { CreateUserDto, QueryUserDto, UpdateUserDto } from './dto/user.dto';
import { UsersService, type UserView } from './users.service';

/** 系统设置：仅超级管理员 */
@Controller('users')
@Roles(Role.admin)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query() query: QueryUserDto): Promise<PageResult<UserView>> {
    return this.usersService.list(query);
  }

  @Get('roles')
  roles(): ReturnType<UsersService['roles']> {
    return this.usersService.roles();
  }

  @Post()
  create(@Body() dto: CreateUserDto): Promise<UserView> {
    return this.usersService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @CurrentUser() operator: AuthenticatedUser,
  ): Promise<UserView> {
    return this.usersService.update(id, dto, operator.id);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() operator: AuthenticatedUser,
  ): Promise<{ id: number }> {
    return this.usersService.remove(id, operator.id);
  }
}
