import { translate } from '@/i18n';
import { useMemo, useState } from 'react';
import { Avatar, Breadcrumb, Dropdown, Layout, Menu, Space, Tag, theme } from 'antd';
import type { MenuProps } from 'antd';
import {
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ReloadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { findMenuPath, filterMenuTree, getMenuTree, type MenuNode } from '@/config/menu';
import { useRolePermissions } from '@/api/modules';
import { useAuthStore, type Role } from '@/stores/auth';
import LanguageSelector from '@/components/LanguageSelector';

const { Header, Sider, Content } = Layout;

const ROLE_LABEL: Record<Role, string> = {
  admin: translate('超级管理员'),
  manager: translate('运营经理'),
  finance: translate('财务'),
  staff: translate('客服'),
  branch: translate('业务中心'),
};

/** 已合并的旧菜单路径 → 现行菜单路径（仅用于菜单高亮 / 面包屑） */
const PATH_ALIASES: Record<string, string> = {
  '/admin/services': '/admin/service-config',
  '/admin/categories': '/admin/service-config',
};

function toAntdItems(nodes: MenuNode[], navigate: (key: string) => void): MenuProps['items'] {
  return nodes.map((node) => ({
    key: node.key,
    icon: node.icon,
    label: node.label,
    children: node.children ? toAntdItems(node.children, navigate) : undefined,
    onClick: node.children ? undefined : () => navigate(node.key),
  }));
}

export default function BasicLayout(): JSX.Element {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, logout } = useAuthStore();
  const { token: themeToken } = theme.useToken();
  const permissionsQuery = useRolePermissions();

  const allowedMenus = useMemo(() => {
    if (!user || !permissionsQuery.isSuccess) return new Set<string>();
    const entry = permissionsQuery.data?.find((item) => item.role === user.role);
    return new Set(entry?.menus ?? []);
  }, [permissionsQuery.data, permissionsQuery.isSuccess, user]);

  const visibleTree = useMemo(
    () => filterMenuTree(getMenuTree(user?.role), allowedMenus),
    [allowedMenus, user?.role],
  );

  const materials = visibleTree.find((node) => node.key === 'materials');
  const materialEntry = materials?.children?.[0]?.key;
  const menuTree = useMemo(() => visibleTree.map((node) =>
    node.key === 'materials' && materialEntry
      ? { ...node, key: materialEntry, children: undefined }
      : node,
  ), [materialEntry, visibleTree]);

  const menuItems = useMemo(
    () => toAntdItems(menuTree, navigate),
    [menuTree, navigate],
  );

  const currentPath = location.pathname;
  // 旧入口（/admin/services、/admin/categories）已合并到「服务与配置管理」，菜单高亮与面包屑统一指向新菜单
  const menuPath = materialEntry && materials?.children?.some((node) => node.key === currentPath)
    ? materialEntry
    : (PATH_ALIASES[currentPath] ?? currentPath);
  const breadcrumbItems = useMemo(() => {
    const chain = findMenuPath(menuTree, menuPath);
    return chain.map((node) => ({ title: node.label }));
  }, [menuTree, menuPath]);

  // 展开当前路径的父级菜单
  const openKeys = useMemo(() => {
    const chain = findMenuPath(menuTree, menuPath);
    return chain.slice(0, -1).map((node) => node.key);
  }, [menuTree, menuPath]);

  const userMenu: MenuProps['items'] = [
    { key: 'role', label: translate('角色：{0}', [user ? ROLE_LABEL[user.role] : '-']), disabled: true },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: translate('退出登录'),
      onClick: () => {
        logout();
        queryClient.clear();
        navigate('/login', { replace: true });
      },
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={220}
        theme="dark"
        style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}
      >
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: collapsed ? '0 24px' : '0 20px',
            color: '#fff',
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: 1,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              width: 26,
              height: 26,
              borderRadius: 7,
              background: themeToken.colorPrimary,
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
            }}
          >
            H
          </span>
          {!collapsed && <span>HOMFIX</span>}
        </div>
        <Menu
          className={collapsed ? undefined : 'homfix-expanded-menu'}
          theme="dark"
          mode="inline"
          items={menuItems}
          selectedKeys={[menuPath]}
          defaultOpenKeys={openKeys}
          style={{ borderInlineEnd: 'none' }}
        />
      </Sider>

      <Layout>
        <Header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 20px',
            background: '#fff',
            boxShadow: '0 1px 4px rgba(0,21,41,.08)',
          }}
        >
          <Space size={12}>
            <span
              role="button"
              tabIndex={0}
              aria-label={collapsed ? translate('展开菜单') : translate('收起菜单')}
              onClick={() => setCollapsed((value) => !value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') setCollapsed((value) => !value);
              }}
              style={{ cursor: 'pointer', fontSize: 18 }}
            >
              {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            </span>
            <Breadcrumb items={breadcrumbItems} />
          </Space>

          <Space size={16}>
            <LanguageSelector />
            {user?.businessCenterName && <Tag color="cyan">{user.businessCenterName}</Tag>}
            <Tag color="blue">{translate('中国 · 深圳')}</Tag>
            <ReloadOutlined
              title={translate('刷新数据')}
              style={{ cursor: 'pointer', color: '#595959' }}
              onClick={() => void queryClient.invalidateQueries()}
            />
            <Dropdown menu={{ items: userMenu }} placement="bottomRight" trigger={['click']}>
              <Space style={{ cursor: 'pointer' }}>
                <Avatar size={30} icon={<UserOutlined />} style={{ background: '#1677ff' }} />
                <span style={{ color: '#1f1f1f' }}>{user?.username ?? translate('未登录')}</span>
              </Space>
            </Dropdown>
          </Space>
        </Header>

        <Content style={{ padding: 20 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
