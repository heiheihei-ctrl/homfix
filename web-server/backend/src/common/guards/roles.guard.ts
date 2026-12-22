import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { RolePermissionsService } from '../../users/role-permissions.service';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthenticatedUser } from '../types/authenticated-user';

// Use Nest route metadata so URL encoding, case and trailing slashes cannot change the policy.
function requiredMenus(controller: string, route: string, role: Role): string[] {
  const branch = role === Role.branch;
  const orders = branch ? '/branch/orders' : '/admin/orders';
  switch (controller) {
    // ManagementController checks the module, operation and menu together.
    case 'management': case 'auth': case 'role-permissions': return [];
    case 'membership-cards': return ['/marketing/membership-cards'];
    case 'message-reminders': return ['/admin/message-reminders'];
    case 'orders': return [orders];
    case 'dashboard': return ['/admin/home'];
    case 'finance': case 'reports': return ['/admin/finance'];
    case 'users': return ['/admin/users'];
    case 'app-users': return ['/admin/app-users'];
    case 'auto-dispatch': return ['/admin/system/auto-dispatch'];
    case 'app-releases': return ['/admin/system/releases'];
    case 'app-content': return ['/admin/home-banner'];
    case 'app-categories': case 'services': return [branch ? '/branch/services' : '/admin/service-config'];
    case 'business-centers': return branch ? ['/branch/business-info', '/branch/home'] : ['/admin/business-centers'];
    case 'technicians':
      if (route === 'available') return [orders];
      return [route === 'credit-rules' ? '/admin/credit-rules' : '/admin/personnel'];
    default: throw new ForbiddenException('未配置接口权限');
  }
}
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly permissions: RolePermissionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('未登录或登录已过期');
    }
    if (requiredRoles?.length && !requiredRoles.includes(user.role)) {
      throw new ForbiddenException(`当前角色（${user.role}）无权访问该资源`);
    }
    const menus = requiredMenus(
      this.reflector.get<string>(PATH_METADATA, context.getClass()),
      this.reflector.get<string>(PATH_METADATA, context.getHandler()),
      user.role,
    );
    if (menus.length) await this.permissions.requireAny(user.role, menus);
    return true;
  }
}
