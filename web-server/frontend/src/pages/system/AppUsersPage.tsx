import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import PageContainer from '@/components/PageContainer';
import {
  useAppUsers,
  useDeleteAppUser,
  useUpdateAppUser,
  type AppUser,
} from '@/api/modules';

const { Text } = Typography;

const KIND: Record<string, { label: string; color: string }> = {
  customer: { label: '客户', color: 'blue' },
  worker: { label: '师傅', color: 'green' },
};

export default function AppUsersPage(): JSX.Element {
  const { message } = App.useApp();
  const [query, setQuery] = useState<{ page: number; pageSize: number; kind?: string }>({
    page: 1,
    pageSize: 10,
  });
  const usersQuery = useAppUsers(query);
  const updateMutation = useUpdateAppUser();
  const deleteMutation = useDeleteAppUser();

  const toggleBlocked = async (record: AppUser, blocked: boolean): Promise<void> => {
    try {
      await updateMutation.mutateAsync({ id: record.id, blocked });
      message.success(blocked ? '已禁用该用户' : '已恢复该用户');
    } catch {
      // 接口错误已由 request 拦截器统一提示
    }
  };

  return (
    <PageContainer
      title="App 用户"
      parents={['用户管理']}
      description="App 注册客户与师傅账号；可禁用或删除，禁用后无法登录 App"
    >
      <Card variant="borderless">
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder="姓名 / 手机号 / 邮箱"
            prefix={<SearchOutlined />}
            style={{ width: 260 }}
            onSearch={(keyword) => setQuery((prev) => ({ ...prev, keyword, page: 1 }))}
          />
          <Select
            allowClear
            placeholder="用户类型"
            style={{ width: 140 }}
            options={[
              { value: 'customer', label: '客户' },
              { value: 'worker', label: '师傅' },
            ]}
            onChange={(kind?: string) => setQuery((prev) => ({ ...prev, kind, page: 1 }))}
          />
        </Space>

        <Table<AppUser>
          rowKey="id"
          size="middle"
          loading={usersQuery.isFetching}
          dataSource={usersQuery.data?.list}
          scroll={{ x: 1080 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: usersQuery.data?.total ?? 0,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 人`,
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
          columns={[
            {
              title: '用户',
              dataIndex: 'name',
              width: 220,
              render: (value: string, record) => (
                <Space direction="vertical" size={0}>
                  <Text strong>{value}</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {record.phone}
                  </Text>
                </Space>
              ),
            },
            {
              title: '类型',
              dataIndex: 'kind',
              width: 90,
              render: (value: string) => (
                <Tag color={KIND[value]?.color ?? 'default'}>{KIND[value]?.label ?? value}</Tag>
              ),
            },
            {
              title: '邮箱',
              dataIndex: 'email',
              width: 200,
              render: (value: string | null) => value || '-',
            },
            {
              title: '会员等级',
              dataIndex: 'memberLevel',
              width: 110,
              render: (value: string) => value || '-',
            },
            {
              title: '订单数',
              dataIndex: 'orderCount',
              width: 90,
              align: 'right',
            },
            {
              title: '注册时间',
              dataIndex: 'createdAt',
              width: 160,
              render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
            },
            {
              title: '状态',
              dataIndex: 'blocked',
              width: 90,
              render: (blocked: boolean) =>
                blocked ? <Tag color="default">已禁用</Tag> : <Tag color="success">正常</Tag>,
            },
            {
              title: '操作',
              key: 'action',
              width: 170,
              fixed: 'right',
              render: (_, record) => (
                <Space size={8}>
                  <Switch
                    checked={!record.blocked}
                    checkedChildren="正常"
                    unCheckedChildren="禁用"
                    loading={updateMutation.isPending}
                    onChange={(checked) => void toggleBlocked(record, !checked)}
                  />
                  <Popconfirm
                    title={`删除 ${record.name}？删除后不可恢复`}
                    okText="删除"
                    cancelText="取消"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      await deleteMutation.mutateAsync(record.id);
                      message.success('已删除');
                    }}
                  >
                    <Button type="link" size="small" danger>
                      删除
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
