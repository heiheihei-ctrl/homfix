import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { RolePermissionsController } from './role-permissions.controller';
import { RolePermissionsService } from './role-permissions.service';

@Module({
  exports: [RolePermissionsService],
  controllers: [UsersController, RolePermissionsController],
  providers: [UsersService, RolePermissionsService],
})
export class UsersModule {}
