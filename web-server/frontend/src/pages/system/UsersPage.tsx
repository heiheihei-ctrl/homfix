import { translate } from '@/i18n';
import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import PageContainer from '@/components/PageContainer';
import {
  useBusinessCenters,
  useDeleteUser,
  useSaveUser,
  useUsers,
  type SystemUser,
} from '@/api/modules';
import { ROLE, ROLE_OPTIONS, type RoleValue } from '@/constants/enums';
import { useAuthStore } from '@/stores/auth';

const { Text } = Typography;

interface FormValues {
  username: string;
  password: string;
  role: RoleValue;
  businessCenterId?: number;
}

export default function UsersPage(): JSX.Element {
  const { message } = App.useApp();
  const currentUser = useAuthStore((state) => state.user);
  const [query, setQuery] = useState<{ page: number; pageSize: number; role?: RoleValue }>({
    page: 1,
    pageSize: 10,
  });
  const [editing, setEditing] = useState<SystemUser | 'new' | null>(null);
  const [form] = Form.useForm<FormValues>();

  const usersQuery = useUsers(query);
  const centersQuery = useBusinessCenters();
  const saveMutation = useSaveUser();
  const deleteMutation = useDeleteUser();
  const role = Form.useWatch('role', form);

  const openEditor = (user: SystemUser | 'new'): void => {
    setEditing(user);
    form.setFieldsValue(
      user === 'new'
        ? { username: '', password: '', role: 'staff', businessCenterId: undefined }
        : {
            username: user.username,
            password: '',
            role: user.role,
            businessCenterId: user.businessCenterId ?? undefined,
          },
    );
  };

  const handleSave = async (): Promise<void> => {
    const values = await form.validateFields();
    const isNew = editing === 'new';
    await saveMutation.mutateAsync({
      id: isNew ? undefined : (editing as SystemUser).id,
      data: isNew
        ? {
            ...values,
            businessCenterId: values.role === 'branch' ? values.businessCenterId : undefined,
          }
        : {
            role: values.role,
            password: values.password || undefined,
            businessCenterId: values.role === 'branch' ? values.businessCenterId : undefined,
          },
    });
    message.success(isNew ? translate('账号已创建') : translate('账号已更新'));
    setEditing(null);
  };

  return (
    <PageContainer
      title={translate('用户管理')}
      parents={[translate('系统管理')]}
      description={translate('后台账号与角色分配（仅超级管理员可见）')}
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor('new')}>
          {translate('新增账号')}
        </Button>
      }
    >
      <Card variant="borderless">
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder={translate('用户名')}
            style={{ width: 220 }}
            onSearch={(keyword) => setQuery((prev) => ({ ...prev, keyword, page: 1 }))}
          />
          <Select
            allowClear
            placeholder={translate('角色')}
            style={{ width: 160 }}
            options={ROLE_OPTIONS}
            onChange={(role?: RoleValue) => setQuery((prev) => ({ ...prev, role, page: 1 }))}
          />
        </Space>

        <Table<SystemUser>
          rowKey="id"
          size="middle"
          loading={usersQuery.isFetching}
          dataSource={usersQuery.data?.list}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: usersQuery.data?.total ?? 0,
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
          columns={[
            { title: 'ID', dataIndex: 'id', width: 70 },
            {
              title: translate('用户名'),
              dataIndex: 'username',
              render: (value: string, record) => (
                <Space>
                  <Text strong>{value}</Text>
                  {record.id === currentUser?.id && (
                    <Tag color="blue" bordered={false}>
                      {translate('当前登录')}
                    </Tag>
                  )}
                </Space>
              ),
            },
            {
              title: translate('角色'),
              dataIndex: 'role',
              width: 140,
              render: (value: RoleValue) => <Tag color={ROLE[value].color}>{ROLE[value].label}</Tag>,
            },
            {
              title: translate('所属业务中心'),
              dataIndex: 'businessCenterId',
              render: (value: number | null) =>
                centersQuery.data?.find((center) => center.id === value)?.name ?? '-',
            },
            {
              title: translate('创建时间'),
              dataIndex: 'createdAt',
              width: 180,
              render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
            },
            {
              title: translate('操作'),
              key: 'action',
              width: 140,
              render: (_, record) => (
                <Space size={4}>
                  <Button type="link" size="small" onClick={() => openEditor(record)}>
                    {translate('编辑')}
                  </Button>
                  <Popconfirm
                    title={translate('确定删除账号 {0}？', [record.username])}
                    okButtonProps={{ danger: true }}
                    disabled={record.id === currentUser?.id}
                    onConfirm={async () => {
                      await deleteMutation.mutateAsync(record.id);
                      message.success(translate('已删除'));
                    }}
                  >
                    <Button type="link" size="small" danger disabled={record.id === currentUser?.id}>
                      {translate('删除')}
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={editing === 'new' ? translate('新增账号') : translate('编辑账号 · {0}', [(editing as SystemUser | null)?.username ?? ''])}
        open={!!editing}
        onOk={() => void handleSave()}
        onCancel={() => setEditing(null)}
        confirmLoading={saveMutation.isPending}
        forceRender
      >
        <Form form={form} layout="vertical" preserve={false} style={{ marginTop: 12 }}>
          <Form.Item
            name="username"
            label={translate('用户名')}
            rules={[
              { required: true, message: translate('请输入用户名') },
              { pattern: /^[a-zA-Z0-9_.-]{3,32}$/, message: translate('3-32 位字母、数字或 _ . -') },
            ]}
          >
            <Input disabled={editing !== 'new'} />
          </Form.Item>
          <Form.Item
            name="password"
            label={editing === 'new' ? translate('密码') : translate('密码（留空则不修改）')}
            rules={
              editing === 'new'
                ? [{ required: true, message: translate('请输入密码') }, { min: 6, message: translate('至少 6 位') }]
                : [{ min: 6, message: translate('至少 6 位') }]
            }
          >
            <Input.Password placeholder={editing === 'new' ? translate('至少 6 位') : translate('不修改请留空')} />
          </Form.Item>
          <Form.Item name="role" label={translate('角色')} rules={[{ required: true }]}>
            <Select options={ROLE_OPTIONS} />
          </Form.Item>
          <Form.Item
            name="businessCenterId"
            label={translate('所属业务中心')}
            hidden={role !== 'branch'}
            rules={
              role === 'branch' ? [{ required: true, message: translate('请选择业务中心') }] : undefined
            }
          >
            <Select
              options={centersQuery.data?.map((center) => ({
                value: center.id,
                label: center.name,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
