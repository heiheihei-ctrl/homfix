import { translate } from '@/i18n';
import type { ReactNode } from 'react';
import { Button, Result } from 'antd';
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

/** 角色路由守卫：越权访问显示 403；菜单型页面同时校验角色已分配的菜单 */
export default function RoleRoute({ roles, children }: Props): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAuthStore((state) => state.user?.role);
  const permissionsQuery = useRolePermissions();

  const allowedRoles = !roles || (role && roles.includes(role));
  const menuEntry = permissionsQuery.data?.find((item) => item.role === role);
  const menuAllowed = menuEntry ? menuEntry.menus.includes(location.pathname) : true;
  const isMenuPath = MENU_KEYS.has(location.pathname);

  // 跨角色分区（后台账号误入 /branch、业务中心误入 /admin）时直接回到自己的首页，而不是给 403
  if (!allowedRoles && isForeignSection(role, location.pathname)) {
    return <Navigate to={homePathForRole(role)} replace />;
  }

  if (!allowedRoles || (isMenuPath && !menuAllowed)) {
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
