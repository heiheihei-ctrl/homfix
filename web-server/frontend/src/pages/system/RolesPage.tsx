import { translate } from '@/i18n';
import { useMemo, useState } from 'react';
import { App, Button, Card, Modal, Space, Table, Tag, Tree, Typography } from 'antd';
import { CheckCircleOutlined, SafetyOutlined } from '@ant-design/icons';
import PageContainer from '@/components/PageContainer';
import { useRolePermissions, useRoles, useSaveRolePermissions, type RoleDefinition } from '@/api/modules';
import { ROLE, type RoleValue } from '@/constants/enums';
import { ADMIN_MENU_TREE, BRANCH_MENU_TREE, filterMenuTree, menuLeafKeys, type MenuNode } from '@/config/menu';

const { Text } = Typography;

interface TreeNodeData {
  key: string;
  title: string;
  children?: TreeNodeData[];
}

const toTreeData = (nodes: MenuNode[]): TreeNodeData[] =>
  nodes.map((node) => ({
    key: node.key,
    title: node.label,
    children: node.children?.length ? toTreeData(node.children) : undefined,
  }));

export default function RolesPage(): JSX.Element {
  const { message } = App.useApp();
  const { data = [], isLoading } = useRoles();
  const permissionsQuery = useRolePermissions();
  const saveMutation = useSaveRolePermissions();
  const [assignRole, setAssignRole] = useState<RoleValue | null>(null);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);

  const menusByRole = useMemo(() => {
    const map = new Map<RoleValue, string[]>();
    permissionsQuery.data?.forEach((item) => map.set(item.role, item.menus));
    return map;
  }, [permissionsQuery.data]);

  const treeNodes = useMemo(() => {
    const allowed = permissionsQuery.data?.find(item => item.role === assignRole)?.assignableMenus;
    return filterMenuTree(assignRole === 'branch' ? BRANCH_MENU_TREE : ADMIN_MENU_TREE, new Set(allowed ?? []));
  }, [assignRole, permissionsQuery.data]);
  const treeData = useMemo(() => toTreeData(treeNodes), [treeNodes]);
  const validMenus = useMemo(() => new Set(menuLeafKeys(treeNodes)), [treeNodes]);

  const labelByKey = useMemo(() => {
    const map = new Map<string, string>();
    const walk = (nodes: MenuNode[]): void => {
      nodes.forEach((node) => {
        map.set(node.key, node.label);
        if (node.children) walk(node.children);
      });
    };
    walk(ADMIN_MENU_TREE);
    walk(BRANCH_MENU_TREE);
    return map;
  }, []);

  const roleLabels = (role: RoleDefinition): string[] => {
    const assigned = menusByRole.get(role.role);
    if (!assigned) return role.permissions.map((permission) => translate(permission));
    return assigned.map((key) => labelByKey.get(key) ?? key);
  };

  const openAssign = (role: RoleValue): void => {
    setAssignRole(role);
    setCheckedKeys(menusByRole.get(role) ?? []);
  };

  const submitAssign = async (): Promise<void> => {
    if (!assignRole || !validMenus.size) return;
    try {
      await saveMutation.mutateAsync({
        role: assignRole,
        menus: checkedKeys.filter((key) => validMenus.has(key)),
      });
      message.success(translate('权限已更新'));
      setAssignRole(null);
    } catch {
      // 接口错误已由 request 拦截器统一提示
    }
  };

  return (
    <PageContainer
      title={translate('角色权限')}
      parents={[translate('系统管理')]}
      description={translate('分配角色可访问的菜单。保存后接口权限立即生效，刷新页面可更新菜单。')}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 248px), 1fr))',
          gap: 16,
        }}
      >
        {data.map((role) => (
            <Card
              key={role.role}
              variant="borderless"
              styles={{ body: { display: 'flex', flexDirection: 'column', gap: 12, flex: 1 } }}
              style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}
              title={
                <Tag color={ROLE[role.role].color} style={{ whiteSpace: 'normal' }}>
                  {ROLE[role.role].label}
                </Tag>
              }
            >
              <Text type="secondary">{translate(role.description)}</Text>
              <Text type="secondary">
                {translate('已分配 {0} 个菜单', [menusByRole.get(role.role)?.length ?? role.permissions.length])}
              </Text>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {role.permissions.map((permission) => (
                  <Space key={permission} size={6}>
                    <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 12 }} />
                    <span style={{ fontSize: 13 }}>{translate(permission)}</span>
                  </Space>
                ))}
              </div>
              <Space wrap size={[8, 8]} style={{ marginTop: 'auto' }}>
                <Text type="secondary">{translate('{0} 个账号', [role.userCount])}</Text>
                {role.role !== 'admin' && (
                  <Button size="small" icon={<SafetyOutlined />} onClick={() => openAssign(role.role)}>
                    {translate('分配权限')}
                  </Button>
                )}
              </Space>
            </Card>
        ))}
      </div>

      <Card variant="borderless" title={translate('权限矩阵')}>
        <Table<RoleDefinition>
          rowKey="role"
          size="middle"
          loading={isLoading}
          dataSource={data}
          pagination={false}
          columns={[
            {
              title: translate('角色'),
              dataIndex: 'role',
              width: 160,
              render: (_, record) => (
                <Tag color={ROLE[record.role].color} style={{ whiteSpace: 'normal' }}>
                  {ROLE[record.role].label}
                </Tag>
              ),
            },
            { title: translate('说明'), dataIndex: 'description', render: (value: string) => translate(value) },
            { title: translate('账号数'), dataIndex: 'userCount', width: 100, align: 'right' },
            {
              title: translate('可见菜单'),
              dataIndex: 'permissions',
              render: (_: string[], record) => (
                <Space size={[4, 4]} wrap>
                  {roleLabels(record).map((permission) => (
                    <Tag key={permission} bordered={false}>
                      {permission}
                    </Tag>
                  ))}
                </Space>
              ),
            },
            {
              title: translate('操作'),
              key: 'action',
              width: 130,
              render: (_, record) =>
                record.role === 'admin' ? (
                  <Text type="secondary">{translate('固定全部权限')}</Text>
                ) : (
                  <Button type="link" size="small" onClick={() => openAssign(record.role)}>
                    {translate('分配权限')}
                  </Button>
                ),
            },
          ]}
        />
      </Card>

      <Modal
        title={translate('分配权限 · {0}', [assignRole ? ROLE[assignRole].label : ''])}
        open={!!assignRole}
        onCancel={() => setAssignRole(null)}
        onOk={() => void submitAssign()}
        okText={translate('保存')}
        cancelText={translate('取消')}
        confirmLoading={saveMutation.isPending}
        width={560}
      >
        <Text type="secondary">{translate('勾选该角色登录后台后可见的菜单。')}{assignRole === 'branch' ? translate('业务中心仅可分配所属中心支持的菜单，总部功能不在此列表中。') : ''}</Text>
        <Tree
          checkable
          defaultExpandAll
          treeData={treeData}
          checkedKeys={checkedKeys}
          onCheck={(keys) =>
            setCheckedKeys((Array.isArray(keys) ? keys : keys.checked).map(String))
          }
          style={{ marginTop: 12 }}
        />
      </Modal>
    </PageContainer>
  );
}
