import { translate } from '@/i18n';
import { useState } from 'react';
import {
  App,
  AutoComplete,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import PageContainer from '@/components/PageContainer';
import {
  useBusinessCenters,
  useCreateBusinessCenter,
  useResetBusinessCenterPassword,
  useUpdateBusinessCenter,
  type BusinessCenter,
  type BusinessCenterInput,
} from '@/api/modules';
import { BUSINESS_CENTER_STATUS, BUSINESS_CENTER_STATUS_OPTIONS, CITY_OPTIONS } from '@/constants/enums';
import { useAuthStore } from '@/stores/auth';

const { Text } = Typography;

export default function BusinessCenterPage(): JSX.Element {
  const { message } = App.useApp();
  const role = useAuthStore((state) => state.user?.role);
  const canEdit = role === 'admin';

  const centersQuery = useBusinessCenters();
  const updateMutation = useUpdateBusinessCenter();
  const createMutation = useCreateBusinessCenter();
  const resetMutation = useResetBusinessCenterPassword();
  const [formTarget, setFormTarget] = useState<'create' | BusinessCenter | null>(null);
  const [centerForm] = Form.useForm<BusinessCenterInput>();

  const data = centersQuery.data ?? [];
  const openCount = data.filter((item) => item.status === 'OPEN').length;
  const totalContract = data.reduce((sum, item) => sum + item.contractAmount, 0);

  const toggleStatus = async (record: BusinessCenter, open: boolean): Promise<void> => {
    try {
      await updateMutation.mutateAsync({ id: record.id, data: { status: open ? 'OPEN' : 'CLOSED' } });
      message.success(translate('{0}已{1}', [record.name, open ? '恢复营业' : '设为闭店']));
    } catch {
      message.error(translate('操作失败，请稍后重试'));
    }
  };

  const openCreate = (): void => {
    centerForm.resetFields();
    centerForm.setFieldsValue({ status: 'OPEN' });
    setFormTarget('create');
  };

  const openEdit = (record: BusinessCenter): void => {
    centerForm.resetFields();
    centerForm.setFieldsValue({
      name: record.name,
      manager: record.manager,
      city: record.city,
      serviceArea: record.serviceArea,
      latitude: record.latitude,
      longitude: record.longitude,
      status: record.status,
    });
    setFormTarget(record);
  };

  const submitCenter = async (): Promise<void> => {
    const values = await centerForm.validateFields();
    try {
      if (formTarget === 'create') {
        const created = await createMutation.mutateAsync(values);
        const username = created.account?.username ?? '';
        Modal.success({
          title: translate('{0} 已创建', [values.name]),
          content: <Space direction="vertical">
            <Text>{translate('登录账号：')}<Text code>{username}</Text></Text>
            <Text>{translate('初始密码：')}<Text code>{created.initialPassword}</Text></Text>
            <Text type="secondary">{translate('初始密码仅显示一次，首次登录必须修改。')}</Text>
          </Space>,
        });
      } else if (formTarget) {
        await updateMutation.mutateAsync({ id: formTarget.id, data: values });
        message.success(translate('{0} 已更新', [values.name]));
      }
      setFormTarget(null);
    } catch {
      // 接口错误已由 request 拦截器统一提示（如城市重复）
    }
  };

  const resetPassword = async (record: BusinessCenter): Promise<void> => {
    try {
      const result = await resetMutation.mutateAsync(record.id);
      Modal.success({
        title: translate('{0} 的登录密码已重置', [record.name]),
        content: (
          <Space direction="vertical" size={2}>
            <Text>
              {translate('登录账号：')}<Text code>{result.username}</Text>
            </Text>
            <Text>
              {translate('初始密码：')}<Text code>{result.password}</Text>
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {translate('初始密码仅显示一次，首次登录必须修改。')}
            </Text>
          </Space>
        ),
      });
    } catch {
      // 接口错误已由 request 拦截器统一提示
    }
  };

  return (
    <PageContainer
      title={translate('业务中心管理')}
      parents={[translate('加盟店管理')]}
      extra={
        canEdit ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {translate('新增业务中心')}
          </Button>
        ) : undefined
      }
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('业务中心')} value={data.length} suffix={translate('个')} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('正常营业')} value={openCount} suffix={translate('个')} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('累计合同额')} value={totalContract} precision={0} prefix="RM" />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless">
        <Table<BusinessCenter>
          rowKey="id"
          loading={centersQuery.isLoading}
          dataSource={data}
          pagination={false}
          scroll={{ x: 1500 }}
          columns={[
            { title: translate('名称'), dataIndex: 'name', width: 150 },
            { title: translate('编码'), dataIndex: 'code', width: 80, render: (value: string) => <Text code>{value}</Text> },
            {
              title: translate('登录账号'),
              key: 'account',
              width: 100,
              render: (_, record) =>
                record.account ? (
                  <Text code>{record.account.username}</Text>
                ) : (
                  <Tag color="warning">{translate('未开通')}</Tag>
                ),
            },
            { title: translate('负责人'), dataIndex: 'manager', width: 90 },
            {
              title: translate('状态'),
              dataIndex: 'status',
              width: 120,
              render: (value: BusinessCenter['status']) => (
                <Tag color={BUSINESS_CENTER_STATUS[value].color}>
                  {BUSINESS_CENTER_STATUS[value].label}
                </Tag>
              ),
            },
            { title: translate('服务区域'), dataIndex: 'serviceArea', width: 170, ellipsis: true },
            {
              title: translate('经纬度'),
              key: 'coordinate',
              width: 150,
              render: (_, record) =>
                record.latitude || record.longitude ? (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {record.latitude.toFixed(6)}, {record.longitude.toFixed(6)}
                  </Text>
                ) : (
                  '-'
                ),
            },
            { title: translate('累计订单'), dataIndex: 'orderCount', width: 100, align: 'right' },
            {
              title: translate('合同额'),
              dataIndex: 'contractAmount',
              width: 130,
              align: 'right',
              render: (value: number) => `RM ${value.toLocaleString('en-MY')}`,
            },
            { title: translate('师傅数'), dataIndex: 'technicianCount', width: 90, align: 'right' },
            ...(canEdit
              ? [
                  {
                    title: translate('操作'),
                    key: 'edit',
                    width: 170,
                    fixed: 'right' as const,
                    render: (_: unknown, record: BusinessCenter) => (
                      <Space size={0}>
                        <Button type="link" size="small" onClick={() => openEdit(record)}>
                          {translate('编辑')}
                        </Button>
                        <Popconfirm
                          title={translate('重置登录密码？')}
                          description={translate('账号 {0} 将获得随机初始密码，旧登录立即失效', [record.account?.username ?? '-'])}
                          okText={translate('重置')}
                          cancelText={translate('取消')}
                          onConfirm={() => void resetPassword(record)}
                        >
                          <Button type="link" size="small">
                            {translate('重置密码')}
                          </Button>
                        </Popconfirm>
                      </Space>
                    ),
                  },
                  {
                    title: translate('营业开关'),
                    key: 'switch',
                    width: 90,
                    fixed: 'right' as const,
                    render: (_: unknown, record: BusinessCenter) => (
                      <Switch
                        checked={record.status === 'OPEN'}
                        checkedChildren={translate('营业')}
                        unCheckedChildren={translate('闭店')}
                        loading={updateMutation.isPending}
                        onChange={(checked) => void toggleStatus(record, checked)}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>

      <Modal
        title={
          formTarget === 'create'
            ? translate('新增业务中心')
            : translate('编辑业务中心 · {0}', [formTarget?.name ?? ''])
        }
        open={!!formTarget}
        onCancel={() => setFormTarget(null)}
        onOk={() => void submitCenter()}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        destroyOnHidden
        width={600}
      >
        <Form
          form={centerForm}
          layout="vertical"
          preserve={false}
          initialValues={{ status: 'OPEN' }}
          style={{ marginTop: 12 }}
        >
          {formTarget === 'create' && (
            <Text type="secondary" style={{ display: 'block', marginTop: -4, marginBottom: 12, fontSize: 12 }}>
              {translate('保存后自动开通中心账号，随机初始密码仅显示一次，首次登录必须修改。')}
            </Text>
          )}
          <Form.Item
            name="name"
            label={translate('中心名称')}
            rules={[{ required: true, message: translate('请输入中心名称') }]}
          >
            <Input placeholder={translate('如 新山业务中心')} maxLength={64} />
          </Form.Item>
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item
              name="city"
              label={translate('覆盖城市')}
              rules={[{ required: true, message: translate('请选择或输入城市') }]}
              style={{ width: 250 }}
            >
              <AutoComplete
                options={CITY_OPTIONS}
                placeholder={translate('选择或输入城市，如 Kota Kinabalu')}
                filterOption={(inputValue, option) =>
                  String(option?.value ?? '')
                    .toLowerCase()
                    .includes(inputValue.toLowerCase())
                }
              />
            </Form.Item>
          </Space>
          <Form.Item
            name="manager"
            label={translate('负责人')}
            rules={[{ required: true, message: translate('请输入负责人') }]}
          >
            <Input placeholder={translate('如 陈伟强')} maxLength={64} />
          </Form.Item>
          <Form.Item
            name="serviceArea"
            label={translate('服务区域')}
            rules={[{ required: true, message: translate('请输入服务区域') }]}
          >
            <Input placeholder={translate('如 新山市区及周边 10km')} maxLength={120} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="latitude"
                label={translate('纬度（Latitude）')}
                rules={[
                  { required: true, message: translate('请输入纬度') },
                  { type: 'number', min: -90, max: 90, message: translate('纬度范围 -90 ~ 90') },
                ]}
              >
                <InputNumber
                  precision={6}
                  step={0.000001}
                  placeholder={translate('如 22.508700')}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="longitude"
                label={translate('经度（Longitude）')}
                rules={[
                  { required: true, message: translate('请输入经度') },
                  { type: 'number', min: -180, max: 180, message: translate('经度范围 -180 ~ 180') },
                ]}
              >
                <InputNumber
                  precision={6}
                  step={0.000001}
                  placeholder={translate('如 114.052500')}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="status" label={translate('状态')}>
            <Select options={BUSINESS_CENTER_STATUS_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
