import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface RoleMenus {
  role: Role;
  menus: string[];
  assignableMenus: string[];
}

/** 后台菜单叶子节点（与 frontend/src/config/menu.tsx 保持一致） */
const ADMIN_MENUS = [
  '/admin/home',
  '/admin/orders',
  '/admin/service-config',
  '/admin/home-banner',
  '/marketing/coupons',
  '/marketing/membership-cards',
  '/admin/message-reminders',
  '/admin/business-centers',
  '/admin/personnel',
  '/admin/after-sales',
  '/admin/warranty-rules',
  '/admin/pricing-rules',
  '/admin/settings',
  '/admin/credit-rules',
  '/admin/risk-control',
  '/admin/blacklist',
  '/admin/training-courses',
  '/admin/training-certificates',
  '/admin/cert-applications',
  '/admin/cert-sessions',
  '/admin/worker-credentials',
  '/admin/worker-certs',
  '/admin/materials',
  '/admin/material-categories',
  '/admin/skills',
  '/admin/users',
  '/admin/app-users',
  '/admin/customer-service',
  '/admin/finance',
  '/admin/withdrawals',
  '/admin/system',
  '/admin/system/releases',
  '/admin/system/auto-dispatch',
];

const BRANCH_MENUS = [
  '/branch/home',
  '/branch/orders',
  '/branch/services',
  '/branch/after-sales',
  '/branch/business-info',
  '/branch/materials',
  '/branch/material-categories',
  '/branch/skills',
];

/** 已合并/下线的菜单 → 现行菜单，读取历史权限时自动迁移 */
const MENU_ALIASES: Record<string, string> = {
  '/admin/services': '/admin/service-config',
  '/admin/categories': '/admin/service-config',
};

function normalizeMenus(menus: string[]): string[] {
  const mapped = menus.flatMap((menu) => MENU_ALIASES[menu] ?? menu);
  return [...new Set(mapped)];
}

function isRoleMenu(role: Role, menu: string): boolean {
  return role === Role.staff && menu === '/admin/after-sales' || DEFAULT_MENUS[role].includes(menu);
}

/** 未保存过自定义权限时的默认菜单 */
const DEFAULT_MENUS: Record<Role, string[]> = {
  admin: ADMIN_MENUS,
  manager: ADMIN_MENUS.filter(
    (menu) => !['/admin/withdrawals', '/admin/users', '/admin/app-users', '/admin/system', '/admin/system/releases', '/admin/system/auto-dispatch'].includes(menu),
  ),
  finance: ['/admin/home', '/admin/orders', '/admin/finance', '/admin/withdrawals'],
  staff: [
    '/admin/home',
    '/admin/orders',
    '/admin/service-config',
    '/admin/personnel',
    '/admin/customer-service',
    '/admin/training-courses',
    '/admin/training-certificates',
  ],
  branch: BRANCH_MENUS,
};

const ROLES: Role[] = [Role.admin, Role.manager, Role.finance, Role.staff, Role.branch];

@Injectable()
export class RolePermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  private assignableMenus(role: Role): string[] {
    return (role === Role.branch ? BRANCH_MENUS : ADMIN_MENUS).filter(menu => isRoleMenu(role, menu));
  }

  async requireAny(role: Role, menus: string[]): Promise<void> {
    if (role === Role.admin) return;
    const stored = await this.prisma.rolePermission.findUnique({ where: { role } });
    const allowed = normalizeMenus(stored?.menus ?? DEFAULT_MENUS[role]);
    if (!menus.some(menu => isRoleMenu(role, menu) && allowed.includes(menu))) {
      throw new ForbiddenException('当前角色没有该菜单权限');
    }
  }

  async list(): Promise<RoleMenus[]> {
    const rows = await this.prisma.rolePermission.findMany();
    const stored = new Map(rows.map((row) => [row.role, row.menus]));
    return ROLES.map((role) => ({
      role,
      assignableMenus: this.assignableMenus(role),
      // 历史权限里的旧菜单（服务管理 / 分类管理）自动合并到「服务与配置管理」，并过滤已下线菜单
      menus: normalizeMenus(role === Role.admin ? ADMIN_MENUS : (stored.get(role) ?? DEFAULT_MENUS[role])).filter((menu) =>
        isRoleMenu(role, menu),
      ),
    }));
  }

  async save(role: Role, menus: string[]): Promise<RoleMenus> {
    const cleaned = [...new Set(normalizeMenus(menus).filter((menu) => isRoleMenu(role, menu)))];
    const updated = await this.prisma.rolePermission.upsert({
      where: { role },
      create: { role, menus: cleaned },
      update: { menus: cleaned },
    });
    return { role: updated.role, menus: updated.menus, assignableMenus: this.assignableMenus(role) };
  }
}
