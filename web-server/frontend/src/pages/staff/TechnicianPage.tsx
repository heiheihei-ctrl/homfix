import { translate } from '@/i18n';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  App,
  AutoComplete,
  Avatar,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Rate,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import PageContainer from '@/components/PageContainer';
import {
  skillChoices,
  useAuditTechnician,
  useDeleteTechnician,
  useSaveTechnician,
  useSkillDictionary,
  useTechnicians,
  useUpdateTechnicianStatus,
  type Technician,
  type TechnicianInput,
} from '@/api/modules';
import {
  CITY_OPTIONS,
  TECHNICIAN_STATUS,
  TECHNICIAN_STATUS_OPTIONS,
  WORKER_ROLE,
  WORKER_ROLE_OPTIONS,
  type TechnicianStatus,
  type WorkerRole,
  type WorkerIdentity,
  workerIdentities,
  workerRoleOf,
} from '@/constants/enums';
import { useAuthStore } from '@/stores/auth';

const { Text } = Typography;

interface Props {
  /** list：师傅档案；audit：入驻审核 */
  mode: 'list' | 'audit';
}

const AVATAR_COLORS = ['#1677ff', '#52c41a', '#fa8c16', '#722ed1', '#13c2c2', '#eb2f96'];

export default function TechnicianPage({ mode }: Props): JSX.Element {
  const { message } = App.useApp();
  const role = useAuthStore((state) => state.user?.role);
  const canManage = role === 'admin' || role === 'manager';
  const navigate = useNavigate();

  const [query, setQuery] = useState<{
    page: number;
    pageSize: number;
    keyword?: string;
    city?: string;
    role?: WorkerRole;
    status?: TechnicianStatus;
  }>({ page: 1, pageSize: 10, status: mode === 'audit' ? 'PENDING_AUDIT' : undefined });

  const techniciansQuery = useTechnicians(query);
  const auditMutation = useAuditTechnician();
  const statusMutation = useUpdateTechnicianStatus();
  const saveMutation = useSaveTechnician();
  const deleteMutation = useDeleteTechnician();
  const [editing, setEditing] = useState<Technician | 'new' | null>(null);
  const dictionary = useSkillDictionary();
  const skillOptions = skillChoices(dictionary.data?.items[0]?.skills,
    editing && editing !== 'new' ? editing.skills : undefined);
  const [form] = Form.useForm<Omit<TechnicianInput, 'role'> & { roles: WorkerIdentity[] }>();

  const openCreate = (): void => {
    setEditing('new');
    form.setFieldsValue({
      name: '',
      phone: '',
      city: '',
      skills: [],
      roles: ['TECHNICIAN'],
      status: 'AVAILABLE',
    });
  };

  const openEdit = (record: Technician): void => {
    setEditing(record);
    form.setFieldsValue({
      name: record.name,
      phone: record.phone,
      city: record.city,
      skills: record.skills,
      roles: workerIdentities(record.role),
      status: record.status,
    });
  };

  const submitEdit = async (): Promise<void> => {
    if (!editing) return;
    const { roles, ...values } = await form.validateFields();
    const isNew = editing === 'new';
    const localPhone = values.phone.replace(/[\s()-]/g, '');
    const phone = /^0[1-9]\d{7,9}$/.test(localPhone) ? '+60' + localPhone.slice(1) : values.phone;
    try {
      await saveMutation.mutateAsync({
        id: isNew ? undefined : editing.id,
        data: { ...values, phone, role: workerRoleOf(roles) },
      });
      message.success(isNew ? translate('已新增人员') : translate('已保存'));
      setEditing(null);
    } catch {
      // 接口错误已由 request 拦截器统一提示
    }
  };

  const removeTechnician = async (record: Technician): Promise<void> => {
    try {
      await deleteMutation.mutateAsync(record.id);
      message.success(translate('已删除'));
    } catch {
      // 接口错误已由 request 拦截器统一提示（如已绑定 App 账号）
    }
  };

  const columns: TableColumnsType<Technician> = [
    {
      title: translate('师傅'),
      dataIndex: 'name',
      width: 220,
      fixed: 'left',
      render: (value: string, record) => (
        <Space>
          <Avatar style={{ background: AVATAR_COLORS[record.id % AVATAR_COLORS.length] }} icon={<UserOutlined />} />
          <Space direction="vertical" size={0}>
            <Text strong>{value}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.phone}
            </Text>
          </Space>
        </Space>
      ),
    },
    { title: translate('城市'), dataIndex: 'city', width: 130 },
    {
      title: translate('类型'),
      dataIndex: 'role',
      width: 150,
      render: (value: WorkerRole) => workerIdentities(value).map((identity) => (
        <Tag key={identity} bordered={false} color={WORKER_ROLE[identity].color}>
          {WORKER_ROLE[identity].label}
        </Tag>
      )),
    },
    {
      title: translate('技能'),
      dataIndex: 'skills',
      width: 200,
      render: (skills: string[]) => (
        <Space size={[4, 4]} wrap>
          {skills.map((skill) => (
            <Tag key={skill} color="blue" bordered={false}>
              {skill}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: translate('评分'),
      dataIndex: 'rating',
      width: 190,
      sorter: (a, b) => a.rating - b.rating,
      render: (value: number) => (
        <Space size={6}>
          <Rate disabled allowHalf value={Math.round(value * 2) / 2} style={{ fontSize: 13 }} />
          <Text>{value.toFixed(1)}</Text>
        </Space>
      ),
    },
    {
      title: translate('累计接单'),
      dataIndex: 'orderCount',
      width: 100,
      align: 'right',
      sorter: (a, b) => a.orderCount - b.orderCount,
    },
    {
      title: translate('状态'),
      dataIndex: 'status',
      width: 100,
      render: (value: TechnicianStatus) => (
        <Tag color={TECHNICIAN_STATUS[value].color}>{TECHNICIAN_STATUS[value].label}</Tag>
      ),
    },
    {
      title: mode === 'audit' ? translate('申请时间') : translate('入驻时间'),
      dataIndex: 'joinedAt',
      width: 120,
      render: (value: string) => dayjs(value).format('YYYY-MM-DD'),
    },
  ];

  if (canManage) {
    columns.push({
      title: translate('操作'),
      key: 'action',
      width: 260,
      fixed: 'right',
      render: (_, record) => {
        if (record.status === 'PENDING_AUDIT') {
          return (
            <Space size={4}>
              {mode === 'list' ? (
                <Button type="link" size="small" onClick={() => navigate('/admin/personnel/' + record.id)}>
                  {translate('查看')}
                </Button>
              ) : null}
              <Popconfirm
                title={translate('通过 {0} 的入驻申请？', [record.name])}
                onConfirm={async () => {
                  await auditMutation.mutateAsync({ id: record.id, action: 'approve' });
                  message.success(translate('已通过审核'));
                }}
              >
                <Button type="link" size="small">
                  {translate('通过')}
                </Button>
              </Popconfirm>
              <Popconfirm
                title={translate('驳回 {0} 的入驻申请？', [record.name])}
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  await auditMutation.mutateAsync({ id: record.id, action: 'reject' });
                  message.success(translate('已驳回'));
                }}
              >
                <Button type="link" size="small" danger>
                  {translate('驳回')}
                </Button>
              </Popconfirm>
              <Popconfirm
                title={translate('删除 {0}？删除后不可恢复', [record.name])}
                okText={translate('删除')}
                cancelText={translate('取消')}
                okButtonProps={{ danger: true }}
                onConfirm={() => void removeTechnician(record)}
              >
                <Button type="link" size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </Space>
          );
        }
        const disabled = record.status === 'DISABLED';
        return (
          <Space size={4}>
            <Button type="link" size="small" onClick={() => navigate('/admin/personnel/' + record.id)}>
              {translate('查看')}
            </Button>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEdit(record)}
            >
              {translate('编辑')}
            </Button>
            <Popconfirm
              title={disabled ? translate('重新启用 {0}？', [record.name]) : translate('停用 {0}？停用后将无法接单', [record.name])}
              onConfirm={async () => {
                await statusMutation.mutateAsync({
                  id: record.id,
                  status: disabled ? 'AVAILABLE' : 'DISABLED',
                });
                message.success(disabled ? translate('已启用') : translate('已停用'));
              }}
            >
              <Button type="link" size="small" danger={!disabled}>
                {disabled ? translate('启用') : translate('停用')}
              </Button>
            </Popconfirm>
            <Popconfirm
              title={translate('删除 {0}？删除后不可恢复', [record.name])}
              okText={translate('删除')}
              cancelText={translate('取消')}
              okButtonProps={{ danger: true }}
              onConfirm={() => void removeTechnician(record)}
            >
              <Button type="link" size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        );
      },
    });
  }

  return (
    <PageContainer
      title={mode === 'audit' ? translate('入驻审核') : translate('人员档案')}
      parents={[translate('人员资源池')]}
      description={
        mode === 'audit'
          ? translate('审核新申请入驻平台的设计师 / 技师资料')
          : translate('平台签约的设计师与技师档案，含类型、技能、评分与接单情况')
      }
      extra={
        canManage && mode === 'list' ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {translate('新增人员')}
          </Button>
        ) : undefined
      }
    >
      <Card variant="borderless">
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder={translate('姓名 / 电话')}
            prefix={<SearchOutlined />}
            style={{ width: 240 }}
            onSearch={(keyword) => setQuery((prev) => ({ ...prev, keyword, page: 1 }))}
          />
          <AutoComplete
            allowClear
            placeholder={translate('城市')}
            style={{ width: 160 }}
            options={CITY_OPTIONS}
            value={query.city}
            onChange={(city?: string) => setQuery((prev) => ({ ...prev, city, page: 1 }))}
          />
          <Select
            allowClear
            placeholder={translate('类型')}
            style={{ width: 120 }}
            options={WORKER_ROLE_OPTIONS}
            value={query.role}
            onChange={(role?: WorkerRole) => setQuery((prev) => ({ ...prev, role, page: 1 }))}
          />
          {mode === 'list' && (
            <Select
              allowClear
              placeholder={translate('状态')}
              style={{ width: 140 }}
              options={TECHNICIAN_STATUS_OPTIONS}
              value={query.status}
              onChange={(status?: TechnicianStatus) => setQuery((prev) => ({ ...prev, status, page: 1 }))}
            />
          )}
        </Space>

        <Table<Technician>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={techniciansQuery.data?.list}
          loading={techniciansQuery.isFetching}
          scroll={{ x: 1200 }}
          locale={{ emptyText: mode === 'audit' ? translate('暂无待审核的申请') : undefined }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: techniciansQuery.data?.total ?? 0,
            showSizeChanger: true,
            showTotal: (total) => translate('共 {0} 人', [total]),
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
        />
      </Card>

      <Modal
        title={editing === 'new' ? translate('新增人员') : editing ? translate('编辑人员 · {0}', [editing.name]) : translate('编辑人员')}
        open={!!editing}
        onCancel={() => setEditing(null)}
        onOk={() => void submitEdit()}
        okText={translate('保存')}
        cancelText={translate('取消')}
        confirmLoading={saveMutation.isPending}
        forceRender
        width={520}
      >
        <Form form={form} layout="vertical" preserve={false} style={{ marginTop: 12 }}>
          <Form.Item
            name="roles"
            label={translate('类型')}
            rules={[{ required: true, message: translate('请选择人员类型') }]}
          >
            <Select mode="multiple" options={WORKER_ROLE_OPTIONS} />
          </Form.Item>
          <Form.Item
            name="name"
            label={translate('姓名')}
            rules={[{ required: true, message: translate('请输入姓名') }]}
          >
            <Input maxLength={64} placeholder={translate('如 Daniel Chee Keong')} />
          </Form.Item>
          <Form.Item
            name="phone"
            label={translate('电话')}
            rules={[{ required: true, message: translate('请输入电话') }]}
          >
            <Input type="tel" maxLength={24} placeholder={translate('如 014-214 4268')} />
          </Form.Item>
          <Form.Item
            name="city"
            label={translate('城市')}
            rules={[{ required: true, message: translate('请选择或输入城市') }]}
          >
            <AutoComplete options={CITY_OPTIONS} placeholder={translate('选择或输入城市')} />
          </Form.Item>
          <Form.Item
            name="skills"
            label={translate('技能')}
            rules={[({ getFieldValue }) => ({ validator: async (_, value: string[]) => {
              const roles = getFieldValue('roles') as WorkerIdentity[] | undefined;
              if (roles?.length === 1 && roles[0] === 'PROJECT_MANAGER') return;
              if (!value?.length) throw new Error(translate('请至少选择一个技能'));
            } })]}
          >
            <Select
              mode="multiple"
              allowClear
              options={skillOptions}
              loading={dictionary.isLoading}
              placeholder={translate('选择技能，可多选')}
            />
          </Form.Item>
          <Form.Item
            name="status"
            label={translate('状态')}
            rules={[{ required: true, message: translate('请选择状态') }]}
          >
            <Select options={TECHNICIAN_STATUS_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
