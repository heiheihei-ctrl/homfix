import { translate } from '@/i18n';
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
  customer: { label: translate('客户'), color: 'blue' },
  worker: { label: translate('师傅'), color: 'green' },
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
      message.success(blocked ? translate('已禁用该用户') : translate('已恢复该用户'));
    } catch {
      // 接口错误已由 request 拦截器统一提示
    }
  };

  return (
    <PageContainer
      title={translate('App 用户')}
      parents={[translate('用户管理')]}
      description={translate('App 注册客户与师傅账号；可禁用或删除，禁用后无法登录 App')}
    >
      <Card variant="borderless">
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder={translate('姓名 / 手机号 / 邮箱')}
            prefix={<SearchOutlined />}
            style={{ width: 260 }}
            onSearch={(keyword) => setQuery((prev) => ({ ...prev, keyword, page: 1 }))}
          />
          <Select
            allowClear
            placeholder={translate('用户类型')}
            style={{ width: 140 }}
            options={[
              { value: 'customer', label: translate('客户') },
              { value: 'worker', label: translate('师傅') },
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
            showTotal: (total) => translate('共 {0} 人', [total]),
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
          columns={[
            {
              title: translate('用户'),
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
              title: translate('类型'),
              dataIndex: 'kind',
              width: 90,
              render: (value: string) => (
                <Tag color={KIND[value]?.color ?? 'default'}>{KIND[value]?.label ?? value}</Tag>
              ),
            },
            {
              title: translate('邮箱'),
              dataIndex: 'email',
              width: 200,
              render: (value: string | null) => value || '-',
            },
            {
              title: translate('会员等级'),
              dataIndex: 'memberLevel',
              width: 110,
              render: (value: string) => value || '-',
            },
            {
              title: translate('订单数'),
              dataIndex: 'orderCount',
              width: 90,
              align: 'right',
            },
            {
              title: translate('注册时间'),
              dataIndex: 'createdAt',
              width: 160,
              render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
            },
            {
              title: translate('状态'),
              dataIndex: 'blocked',
              width: 90,
              render: (blocked: boolean) =>
                blocked ? <Tag color="default">{translate('已禁用')}</Tag> : <Tag color="success">{translate('正常')}</Tag>,
            },
            {
              title: translate('操作'),
              key: 'action',
              width: 170,
              fixed: 'right',
              render: (_, record) => (
                <Space size={8}>
                  <Switch
                    checked={!record.blocked}
                    checkedChildren={translate('正常')}
                    unCheckedChildren={translate('禁用')}
                    loading={updateMutation.isPending}
                    onChange={(checked) => void toggleBlocked(record, !checked)}
                  />
                  <Popconfirm
                    title={translate('删除 {0}？删除后不可恢复', [record.name])}
                    okText={translate('删除')}
                    cancelText={translate('取消')}
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      await deleteMutation.mutateAsync(record.id);
                      message.success(translate('已删除'));
                    }}
                  >
                    <Button type="link" size="small" danger>
                      {translate('删除')}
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
