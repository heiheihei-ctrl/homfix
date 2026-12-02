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
  const [feeTarget, setFeeTarget] = useState<BusinessCenter | null>(null);
  const [form] = Form.useForm<{ feeRate: number }>();
  const [formTarget, setFormTarget] = useState<'create' | BusinessCenter | null>(null);
  const [centerForm] = Form.useForm<BusinessCenterInput>();

  const data = centersQuery.data ?? [];
  const openCount = data.filter((item) => item.status === 'OPEN').length;
  const totalContract = data.reduce((sum, item) => sum + item.contractAmount, 0);

  const toggleStatus = async (record: BusinessCenter, open: boolean): Promise<void> => {
    try {
      await updateMutation.mutateAsync({ id: record.id, data: { status: open ? 'OPEN' : 'CLOSED' } });
      message.success(`${record.name}已${open ? '恢复营业' : '设为闭店'}`);
    } catch {
      message.error('操作失败，请稍后重试');
    }
  };

  const openFeeModal = (record: BusinessCenter): void => {
    setFeeTarget(record);
    form.setFieldsValue({ feeRate: record.feeRate });
  };

  const submitFee = async (): Promise<void> => {
    if (!feeTarget) return;
    const values = await form.validateFields();
    try {
      await updateMutation.mutateAsync({ id: feeTarget.id, data: { feeRate: values.feeRate } });
      message.success('平台管理费比例已更新');
      setFeeTarget(null);
    } catch {
      message.error('更新失败，请稍后重试');
    }
  };

  const openCreate = (): void => {
    centerForm.resetFields();
    centerForm.setFieldsValue({ feeRate: 15, status: 'OPEN' });
    setFormTarget('create');
  };

  const openEdit = (record: BusinessCenter): void => {
    centerForm.resetFields();
    centerForm.setFieldsValue({
      name: record.name,
      manager: record.manager,
      city: record.city,
      serviceArea: record.serviceArea,
      feeRate: record.feeRate,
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
        const password = created.initialPassword ?? `${username}123456`;
        message.success(
          `${values.name} 已创建，登录账号 ${username}，初始密码 ${password}`,
          8,
        );
      } else if (formTarget) {
        await updateMutation.mutateAsync({ id: formTarget.id, data: values });
        message.success(`${values.name} 已更新`);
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
        title: `${record.name} 的登录密码已重置`,
        content: (
          <Space direction="vertical" size={2}>
            <Text>
              登录账号：<Text code>{result.username}</Text>
            </Text>
            <Text>
              初始密码：<Text code>{result.password}</Text>
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              请把账号密码告知该中心负责人；如需更换可再次点击「重置密码」。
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
      title="业务中心管理"
      parents={['加盟店管理']}
      extra={
        canEdit ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新增业务中心
          </Button>
        ) : undefined
      }
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title="业务中心" value={data.length} suffix="个" />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title="正常营业" value={openCount} suffix="个" />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title="累计合同额" value={totalContract} precision={0} prefix="RM" />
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
            { title: '名称', dataIndex: 'name', width: 150 },
            { title: '编码', dataIndex: 'code', width: 80, render: (value: string) => <Text code>{value}</Text> },
            {
              title: '登录账号',
              key: 'account',
              width: 100,
              render: (_, record) =>
                record.account ? (
                  <Text code>{record.account.username}</Text>
                ) : (
                  <Tag color="warning">未开通</Tag>
                ),
            },
            { title: '负责人', dataIndex: 'manager', width: 90 },
            {
              title: '状态',
              dataIndex: 'status',
              width: 120,
              render: (value: BusinessCenter['status']) => (
                <Tag color={BUSINESS_CENTER_STATUS[value].color}>
                  {BUSINESS_CENTER_STATUS[value].label}
                </Tag>
              ),
            },
            {
              title: '平台管理费比例',
              dataIndex: 'feeRate',
              width: 140,
              align: 'right',
              render: (value: number, record) => (
                <span>
                  {value}%
                  {canEdit && (
                    <Button type="link" size="small" onClick={() => openFeeModal(record)}>
                      调整
                    </Button>
                  )}
                </span>
              ),
            },
            { title: '服务区域', dataIndex: 'serviceArea', width: 170, ellipsis: true },
            {
              title: '经纬度',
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
            { title: '累计订单', dataIndex: 'orderCount', width: 100, align: 'right' },
            {
              title: '合同额',
              dataIndex: 'contractAmount',
              width: 130,
              align: 'right',
              render: (value: number) => `RM ${value.toLocaleString('en-MY')}`,
            },
            { title: '师傅数', dataIndex: 'technicianCount', width: 90, align: 'right' },
            ...(canEdit
              ? [
                  {
                    title: '操作',
                    key: 'edit',
                    width: 170,
                    fixed: 'right' as const,
                    render: (_: unknown, record: BusinessCenter) => (
                      <Space size={0}>
                        <Button type="link" size="small" onClick={() => openEdit(record)}>
                          编辑
                        </Button>
                        <Popconfirm
                          title="重置登录密码？"
                          description={`账号 ${record.account?.username ?? '-'} 的密码将重置为「账号 + 123456」`}
                          okText="重置"
                          cancelText="取消"
                          onConfirm={() => void resetPassword(record)}
                        >
                          <Button type="link" size="small">
                            重置密码
                          </Button>
                        </Popconfirm>
                      </Space>
                    ),
                  },
                  {
                    title: '营业开关',
                    key: 'switch',
                    width: 90,
                    fixed: 'right' as const,
                    render: (_: unknown, record: BusinessCenter) => (
                      <Switch
                        checked={record.status === 'OPEN'}
                        checkedChildren="营业"
                        unCheckedChildren="闭店"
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
        title={`调整平台管理费比例 · ${feeTarget?.name ?? ''}`}
        open={!!feeTarget}
        onCancel={() => setFeeTarget(null)}
        onOk={() => void submitFee()}
        confirmLoading={updateMutation.isPending}
        forceRender
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="feeRate"
            label="平台管理费比例（%）"
            rules={[{ required: true, message: '请输入比例' }]}
          >
            <InputNumber min={1} max={50} precision={0} addonAfter="%" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          formTarget === 'create'
            ? '新增业务中心'
            : `编辑业务中心 · ${formTarget?.name ?? ''}`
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
          initialValues={{ feeRate: 15, status: 'OPEN' }}
          style={{ marginTop: 12 }}
        >
          {formTarget === 'create' && (
            <Text type="secondary" style={{ display: 'block', marginTop: -4, marginBottom: 12, fontSize: 12 }}>
              保存后自动开通该中心的登录账号：账号取中心编码小写（如 BC-03 → bc03），初始密码为「账号 + 123456」；若账号已存在会自动追加序号。
            </Text>
          )}
          <Form.Item
            name="name"
            label="中心名称"
            rules={[{ required: true, message: '请输入中心名称' }]}
          >
            <Input placeholder="如 新山业务中心" maxLength={64} />
          </Form.Item>
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item
              name="city"
              label="覆盖城市"
              rules={[{ required: true, message: '请选择或输入城市' }]}
              style={{ width: 250 }}
            >
              <AutoComplete
                options={CITY_OPTIONS}
                placeholder="选择或输入城市，如 Kota Kinabalu"
                filterOption={(inputValue, option) =>
                  String(option?.value ?? '')
                    .toLowerCase()
                    .includes(inputValue.toLowerCase())
                }
              />
            </Form.Item>
            <Form.Item
              name="feeRate"
              label="平台管理费比例（%）"
              rules={[{ required: true, message: '请输入比例' }]}
              style={{ width: 220 }}
            >
              <InputNumber min={1} max={50} precision={0} addonAfter="%" style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Form.Item
            name="manager"
            label="负责人"
            rules={[{ required: true, message: '请输入负责人' }]}
          >
            <Input placeholder="如 陈伟强" maxLength={64} />
          </Form.Item>
          <Form.Item
            name="serviceArea"
            label="服务区域"
            rules={[{ required: true, message: '请输入服务区域' }]}
          >
            <Input placeholder="如 新山市区及周边 10km" maxLength={120} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="latitude"
                label="纬度（Latitude）"
                rules={[
                  { required: true, message: '请输入纬度' },
                  { type: 'number', min: -90, max: 90, message: '纬度范围 -90 ~ 90' },
                ]}
              >
                <InputNumber
                  precision={6}
                  step={0.000001}
                  placeholder="如 3.139000"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="longitude"
                label="经度（Longitude）"
                rules={[
                  { required: true, message: '请输入经度' },
                  { type: 'number', min: -180, max: 180, message: '经度范围 -180 ~ 180' },
                ]}
              >
                <InputNumber
                  precision={6}
                  step={0.000001}
                  placeholder="如 101.686900"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="status" label="状态"> 
            <Select options={BUSINESS_CENTER_STATUS_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
