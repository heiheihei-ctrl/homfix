import type { Role } from '@/stores/auth';

/** 各角色登录后的默认首页 */
export function homePathForRole(role?: Role | null): string {
  return role === 'branch' ? '/branch/home' : '/admin/home';
}

/**
 * 校验回跳地址是否属于当前角色的菜单范围：
 * - 业务中心账号只能回到 /branch/*
 * - 后台账号不能回到 /branch/*（否则会撞上 403）
 * 不合法时回落到角色首页。
 */
export function safeRedirect(role: Role | null | undefined, redirect: string | null): string {
  const home = homePathForRole(role);
  if (!redirect) return home;
  const isBranchPath = redirect === '/branch' || redirect.startsWith('/branch/');
  if (role === 'branch') return isBranchPath ? redirect : home;
  return isBranchPath ? home : redirect;
}

/** 是否跨角色分区（用于路由守卫自动回到自己的首页，而不是展示 403） */
export function isForeignSection(role: Role | null | undefined, pathname: string): boolean {
  const isBranchPath = pathname === '/branch' || pathname.startsWith('/branch/');
  if (role === 'branch') return pathname === '/admin' || pathname.startsWith('/admin/');
  return isBranchPath;
}
