import { translate } from '@/i18n';
import type { ReactNode } from 'react';
import { Button, Result, Skeleton } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_MENU_TREE, BRANCH_MENU_TREE, menuLeafKeys } from '@/config/menu';
import { useRolePermissions } from '@/api/modules';
import { useAuthStore, type Role } from '@/stores/auth';
import { homePathForRole, isForeignSection } from '@/utils/role';

interface Props {
  /** 允许访问的角色，缺省表示登录即可 */
  roles?: Role[];
  children: ReactNode;
}

const MENU_KEYS = new Set([
  ...menuLeafKeys(ADMIN_MENU_TREE),
  ...menuLeafKeys(BRANCH_MENU_TREE),
]);

function menuForPath(pathname: string): string | undefined {
  const path = pathname.toLowerCase().replace(/\/+$/, '');
  if (MENU_KEYS.has(path)) return path;
  if (path === '/branch') return '/branch/home';
  if (path === '/dashboard') return '/admin/home';
  if (path.startsWith('/orders/')) return '/admin/orders';
  if (/^\/(admin\/(services|categories)|services\/|categories)/.test(path)) return '/admin/service-config';
  if (/^\/(admin\/personnel\/|staff\/|audit\/)/.test(path)) return '/admin/personnel';
  if (path.startsWith('/franchise/')) return '/admin/business-centers';
  if (path.startsWith('/supervision/')) return '/admin/risk-control';
  if (path.startsWith('/finance/') || path.startsWith('/reports/')) return '/admin/finance';
  if (path === '/training/certificates') return '/admin/training-certificates';
  if (path === '/training/courses' || path === '/admin/course-exams') return '/admin/training-courses';
  if (path === '/system/users') return '/admin/users';
  if (path === '/system/roles') return '/admin/system';
}

/** 角色路由守卫：越权访问显示 403；菜单型页面同时校验角色已分配的菜单 */
export default function RoleRoute({ roles, children }: Props): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAuthStore((state) => state.user?.role);
  const permissionsQuery = useRolePermissions();

  const allowedRoles = !roles || (role && roles.includes(role));
  const menuEntry = permissionsQuery.data?.find((item) => item.role === role);
  if (permissionsQuery.isPending) return <Skeleton active />;
  const key = menuForPath(location.pathname);
  const menuAllowed = permissionsQuery.isSuccess && key && menuEntry?.menus.includes(key);

  // 跨角色分区（后台账号误入 /branch、业务中心误入 /admin）时直接回到自己的首页，而不是给 403
  if (!allowedRoles && isForeignSection(role, location.pathname)) {
    return <Navigate to={homePathForRole(role)} replace />;
  }

  if (!allowedRoles || !menuAllowed) {
    return (
      <Result
        status="403"
        title="403"
        subTitle={translate('当前账号无权访问该页面，请使用有权限的账号登录。')}
        extra={
          <Button type="primary" onClick={() => navigate(-1)}>
            {translate('返回上一页')}
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
}
