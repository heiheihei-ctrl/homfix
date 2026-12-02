import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * 声明访问本接口所需角色（满足任意一个即可）。
 * 与全局 RolesGuard 配合使用：
 *   @Roles(Role.admin, Role.manager)
 */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
