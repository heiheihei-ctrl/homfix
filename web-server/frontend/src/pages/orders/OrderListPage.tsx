import { translate } from '@/i18n';
import { canDispatchConstruction, constructionTeam, isRenovationConstruction } from './construction';
import { useMemo, useState } from 'react';
import {
  App,
  AutoComplete,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  ReloadOutlined,
  RobotOutlined,
  SearchOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import PageContainer from '@/components/PageContainer';
import {
  useAssignOrder,
  useAssignProjectManager,
  useWorkerException,
  useAvailableTechnicians,
  useOrders,
  useOrderDetail,
  useOrderSummary,
  useUpdateOrderStatus,
  type Order,
  type OrderQuery,
} from '@/api/modules';
import {
  CITY_OPTIONS,
  ORDER_STATUS,
  ORDER_STATUS_OPTIONS,
  SERVICE_CATEGORY,
  type OrderStatus,
  workerIdentities,
} from '@/constants/enums';
import { formatCurrency } from '@/utils/format';
import { useAuthStore } from '@/stores/auth';
import OrderDetailDrawer from './OrderDetailDrawer';

const { Text } = Typography;

/** App 下单写入的付款明细（Service fee / 增项等） */
interface MobilePayment {
  status?: string;
  amount?: unknown;
}

function readPayments(order: Order): MobilePayment[] {
  const data = order.mobileData;
  if (!data || typeof data !== 'object') return [];
  const payments = (data as { payments?: unknown }).payments;
  return Array.isArray(payments)
    ? payments.filter((item): item is MobilePayment => !!item && typeof item === 'object')
    : [];
}

/** 后台列表展示的支付状态：与 App 订单详情「付款信息」一致 */
function paymentSummary(order: Order): { label: string; color: string } {
  const payments = readPayments(order);
  if (!payments.length) return { label: translate('未支付'), color: 'default' };
  const paid = payments.filter((item) => item.status === 'paid').length;
  const pending = payments.filter((item) => item.status === 'pending').length;
  const refunded = payments.filter((item) => item.status === 'refunded').length;
  if (pending && paid) return { label: translate('部分支付'), color: 'warning' };
  if (pending) return { label: translate('待付'), color: 'warning' };
  if (paid) return { label: translate('已付'), color: 'success' };
  if (refunded) return { label: translate('已退款'), color: 'error' };
  return { label: translate('未支付'), color: 'default' };
}

interface Props {
  /** 子菜单预设状态（如"待派单"），不传则展示全部并显示 Tab */
  presetStatus?: OrderStatus;
  title: string;
}

export default function OrderListPage({ presetStatus, title }: Props): JSX.Element {
  const { message } = App.useApp();
  const role = useAuthStore((state) => state.user?.role);
  const canAssign = role === 'admin' || role === 'manager' || role === 'staff' || role === 'branch';
  const canChangeStatus = role === 'admin' || role === 'manager' || role === 'branch';

  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState<OrderQuery>({
    page: 1,
    pageSize: 10,
    status: presetStatus,
    // 支持从地图/其他页面带城市跳转：/orders/list?city=Penang
    city: searchParams.get('city') ?? undefined,
  });
  const [keywordInput, setKeywordInput] = useState('');
  const [detail, setDetail] = useState<Order | null>(null);
  const [exception, setException] = useState<{ order: Order; action: 'reassign' | 'checkin-approval' }>();
  const [workerId, setWorkerId] = useState<number>();
  const [replacementId, setReplacementId] = useState<number>();
  const [reason, setReason] = useState('');
  const exceptionMutation = useWorkerException();
  const replacing = exception?.action === 'reassign';
  const target = exception?.order;
  const members = target ? constructionTeam(target).filter(member => member.status !== 'rejected') : [];
  const currentIds = members.length ? members.map(member => member.assigneeId) :
    target?.technicianId ? [target.technicianId] : [];
  const isDesign = target?.taskData?.phase === 'design';
  const replacements = useAvailableTechnicians(target?.city, isDesign ? undefined : target?.requiredSkills, replacing);
  const openException = (order: Order, action: 'reassign' | 'checkin-approval') => {
    setWorkerId(order.technicianId ?? undefined);
    setReplacementId(undefined);
    setReason('');
    setException({ order, action });
  };
  const [assignTarget, setAssignTarget] = useState<Order | null>(null);
  const [managerTarget, setManagerTarget] = useState<Order | null>(null);
  const [selectedManager, setSelectedManager] = useState<number>();
  const managerMutation = useAssignProjectManager();
  const managers = useAvailableTechnicians(undefined, undefined, !!managerTarget, 'PROJECT_MANAGER');
  const [selectedTech, setSelectedTech] = useState<number>();
  const [selectedTeam, setSelectedTeam] = useState<number[]>([]);

  const ordersQuery = useOrders(query);
  const detailQuery = useOrderDetail(detail?.id);
  const summaryQuery = useOrderSummary();
  const assignMutation = useAssignOrder();
  const statusMutation = useUpdateOrderStatus();
  const constructionAssignment = !!assignTarget && canDispatchConstruction(assignTarget);
  const designAssignment = !constructionAssignment && assignTarget?.taskData?.phase === 'design';
  const assignedIds = new Set(assignTarget ? constructionTeam(assignTarget)
    .filter((entry) => entry.status !== 'rejected')
    .map((entry) => entry.assigneeId) : []);
  if (constructionAssignment && assignTarget?.technicianId && !constructionTeam(assignTarget).length) {
    assignedIds.add(assignTarget.technicianId);
  }
  const techniciansQuery = useAvailableTechnicians(
    assignTarget?.city,
    designAssignment ? undefined : assignTarget?.requiredSkills,
    !!assignTarget,
  );

  const eligibleWorkers = (techniciansQuery.data ?? []).filter(
    (worker) => workerIdentities(worker.role).includes(designAssignment ? 'DESIGNER' : 'TECHNICIAN') && !assignedIds.has(worker.id),
  );

  const patchQuery = (patch: Partial<OrderQuery>): void =>
    setQuery((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));

  const changeStatus = async (order: Order, status: OrderStatus): Promise<void> => {
    await statusMutation.mutateAsync({ id: order.id, status });
    message.success(translate('订单 {0} 已{1}', [order.orderNo, ORDER_STATUS[status].label]));
  };

  const handleAssign = async (): Promise<void> => {
    if (!assignTarget || (constructionAssignment ? !selectedTeam.length : !selectedTech)) return;
    const assigned = await assignMutation.mutateAsync({
      id: assignTarget.id,
      ...(constructionAssignment ? { technicianIds: selectedTeam } : { technicianId: selectedTech }),
    });
    message.success(constructionAssignment ? translate('施工任务已派发') : translate('已派单给 {0}', [assigned.technicianName]));
    setDetail((current) => current?.id === assigned.id ? assigned : current);
    setAssignTarget(null);
    setSelectedTech(undefined);
    setSelectedTeam([]);
  };

  /**
   * 智能派单建议：候选项已由后端按「城市 + 服务技能」过滤，
   * 这里直接取评分最高的可接单人员。
   */
  const suggestTechnician = (): void => {
    const list = eligibleWorkers;
    if (!list.length) {
      message.warning(translate('该城市暂无可接单人员'));
      return;
    }
    const best = [...list].sort((a, b) => b.rating - a.rating)[0];
    if (constructionAssignment) setSelectedTeam((ids) => [...new Set([...ids, best.id])]);
    else setSelectedTech(best.id);
    message.success(
      translate('已推荐评分最高且技能匹配的{0}：{1}', [designAssignment ? '设计师' : '技师', best.name]),
    );
  };

  const columns = useMemo<TableColumnsType<Order>>(
    () => [
      {
        title: translate('订单号'),
        dataIndex: 'orderNo',
        width: 150,
        fixed: 'left',
        render: (value: string, record) => (
          <Typography.Link onClick={() => setDetail(record)}>{value}</Typography.Link>
        ),
      },
      {
        title: translate('客户'),
        dataIndex: 'customerName',
        width: 170,
        render: (value: string, record) => (
          <Space direction="vertical" size={0}>
            <Text>{value}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.phone}
            </Text>
          </Space>
        ),
      },
      {
        title: translate('服务项目'),
        dataIndex: 'serviceName',
        width: 170,
        render: (value: string, record) => (
          <Space size={4} wrap>
            <span>{value}</span>
            <Tag bordered={false} color={SERVICE_CATEGORY[record.category].color}>
              {SERVICE_CATEGORY[record.category].label}
            </Tag>
          </Space>
        ),
      },
      { title: translate('城市'), dataIndex: 'city', width: 120 },
      {
        title: translate('金额'),
        dataIndex: 'amount',
        width: 120,
        align: 'right',
        render: (value: number) => <Text strong>{formatCurrency(value)}</Text>,
      },
      {
        title: translate('师傅'),
        dataIndex: 'technicianName',
        width: 150,
        render: (value: string | null) => value ?? <Text type="secondary">{translate('未派单')}</Text>,
      },
      {
        title: translate('支付状态'),
        key: 'paymentStatus',
        width: 110,
        render: (_, record) => {
          const status = paymentSummary(record);
          return (
            <Tag color={status.color} bordered={false}>
              {status.label}
            </Tag>
          );
        },
      },
      {
        title: translate('状态'),
        dataIndex: 'status',
        width: 100,
        render: (value: OrderStatus, record: Order) => (
          <Space size={4} wrap>
            {(value !== 'PROCESSING' || record.mobileData?.unableReview?.status !== 'pending') && (
              <Tag color={ORDER_STATUS[value].color}>{ORDER_STATUS[value].label}</Tag>
            )}
            {record.mobileData?.refundRequest?.status === 'pending' && (
              <Tag color="orange">{translate('退款申请')}</Tag>
            )}
            {record.mobileData?.unableReview?.status === 'pending' && (
              <Tag color="orange">{translate('无法维修审核')}</Tag>
            )}
          </Space>
        ),
      },
      {
        title: translate('下单时间'),
        dataIndex: 'createdAt',
        width: 150,
        render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
      },
      {
        title: translate('操作'),
        key: 'action',
        width: 246,
        fixed: 'right',
        render: (_, record) => (
          <Space size={4} wrap>
            <Button type="link" size="small" onClick={() => setDetail(record)}>
              {translate('详情')}
            </Button>
            {record.managerDispatch && record.mobileData?.managerInvitation === 'pending' && (
              <Tag color="orange">{translate('项目经理待接单')}</Tag>
            )}
            {record.managerDispatch && record.mobileData?.managerInvitation === 'declined' && (
              <Tag color="red">{translate('项目经理已拒单')}</Tag>
            )}
            {canAssign && record.managerDispatch && record.status !== 'COMPLETED' && record.status !== 'CANCELLED' && (
              <Button type="link" size="small" onClick={() => {
                setManagerTarget(record);
                setSelectedManager(record.projectManagerId ?? undefined);
              }}>{record.projectManagerId ? translate('更换项目经理') : translate('指定项目经理')}</Button>
            )}
            {canAssign && !record.managerDispatch && (canDispatchConstruction(record) || (record.status === 'PENDING' &&
              !isRenovationConstruction(record) &&
              record.mobileData?.state !== 'material_confirm' &&
              !(record.mobileData?.type === 'renovation' && record.mobileData.state === 'construction') &&
              !(record.taskData?.phase === 'design' && Array.isArray(record.mobileData?.designFiles) &&
                record.mobileData.designFiles.length))) && (
              <Button
                type={canDispatchConstruction(record) ? 'primary' : 'link'}
                size="small"
                onClick={() => setAssignTarget(record)}
              >
                {canDispatchConstruction(record) ? translate('派施工任务') : translate('派单')}
              </Button>
            )}
            {record.status === 'PROCESSING' && canChangeStatus && !record.managerDispatch && record.technicianId &&
              !record.mobileData?.acceptedAt && !['waiting_confirm', 'done', 'unable'].includes(String(record.taskData?.status)) && (
              <Button type="link" size="small" onClick={() => openException(record, 'reassign')}>{translate('改派')}</Button>
            )}
            {canAssign && record.technicianId &&
              ((record.status === 'PROCESSING' && record.taskData?.status === 'doing' &&
                (!record.taskData.checkin || constructionTeam(record).length > 0)) ||
                (record.mobileData?.afterSale as { status?: string })?.status === 'PROCESSING') && (
              <Button type="link" size="small" onClick={() => openException(record, 'checkin-approval')}>{translate('打卡报备')}</Button>
            )}
            {(record.status === 'PENDING' || record.status === 'PROCESSING') && canChangeStatus &&
              !record.mobileData?.acceptedAt && !record.mobileData?.cancellationFeePending &&
              !readPayments(record).some(line => line.status === 'paid' && Number(line.amount) > 0) && (
              <Popconfirm
                title={translate('确定取消该订单？')}
                okButtonProps={{ danger: true }}
                onConfirm={() => changeStatus(record, 'CANCELLED')}
              >
                <Button type="link" size="small" danger>
                  {translate('取消')}
                </Button>
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canAssign, canChangeStatus],
  );

  const summary = summaryQuery.data;
  const tabItems = [
    { key: 'ALL', label: translate('全部'), count: summary?.ALL },
    ...ORDER_STATUS_OPTIONS.map((option) => ({
      key: option.value,
      label: option.label,
      count: summary?.[option.value],
    })),
    { key: 'PENDING_REVIEW', label: translate('待审核'), count: summary?.PENDING_REVIEW },
  ].map((item) => ({
    key: item.key,
    label: (
      <Space size={6}>
        {item.label}
        <Badge
          count={item.count ?? 0}
          overflowCount={999}
          showZero
          color={item.key === 'PENDING' ? '#faad14' : '#d9d9d9'}
          style={{ color: item.key === 'PENDING' ? '#fff' : '#595959' }}
        />
      </Space>
    ),
  }));

  return (
    <PageContainer
      title={title}
      parents={[translate('订单管理')]}
      description={translate('管理客户下单、派单给师傅以及履约状态流转')}
    >
      <Card variant="borderless" styles={{ body: { paddingTop: presetStatus ? 20 : 4 } }}>
        {!presetStatus && (
          <Tabs
            activeKey={query.review ? 'PENDING_REVIEW' : query.status ?? 'ALL'}
            items={tabItems}
            onChange={(key) => patchQuery({
              status: key === 'ALL' || key === 'PENDING_REVIEW' ? undefined : (key as OrderStatus),
              review: key === 'PENDING_REVIEW' ? 'pending' : undefined,
            })}
          />
        )}

        <Space wrap style={{ marginBottom: 16 }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={translate('订单号 / 客户 / 电话 / 服务')}
            style={{ width: 260 }}
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            onPressEnter={() => patchQuery({ keyword: keywordInput })}
            onClear={() => patchQuery({ keyword: undefined })}
          />
          <AutoComplete
            allowClear
            placeholder={translate('城市（可选可输入）')}
            style={{ width: 180 }}
            options={CITY_OPTIONS}
            value={query.city}
            onChange={(city?: string) => patchQuery({ city })}
          />
          <Button type="primary" onClick={() => patchQuery({ keyword: keywordInput })}>
            {translate('查询')}
          </Button>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              setKeywordInput('');
              setQuery({ page: 1, pageSize: query.pageSize, status: presetStatus });
            }}
          >
            {translate('重置')}
          </Button>
        </Space>

        <Table<Order>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={ordersQuery.data?.list}
          loading={ordersQuery.isFetching}
          scroll={{ x: 1460 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: ordersQuery.data?.total ?? 0,
            showSizeChanger: true,
            showTotal: (total) => translate('共 {0} 条', [total]),
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
        />
      </Card>

      {/* 订单详情 */}
      <OrderDetailDrawer
        order={detailQuery.data ?? detail}
        loading={detailQuery.isLoading}
        onClose={() => setDetail(null)}
        onReviewed={(updated) => {
          setDetail(updated);
          void detailQuery.refetch();
        }}
        canUploadDesign={canAssign}
        onDispatchConstruction={canAssign ? setAssignTarget : undefined}
      />

      <Modal
        open={!!exception}
        title={replacing ? translate('改派任务') : translate('批准例外打卡（15 分钟内一次）')}
        confirmLoading={exceptionMutation.isPending}
        okButtonProps={{ disabled: !workerId || !reason.trim() || (replacing && !replacementId) }}
        onCancel={() => setException(undefined)}
        onOk={async () => {
          if (!exception || !workerId) return;
          await exceptionMutation.mutateAsync({
            action: exception.action, id: exception.order.id, technicianId: workerId, reason: reason.trim(),
            ...(replacing ? { replacementId } : {}),
          });
          message.success(replacing ? translate('已改派') : translate('已批准例外打卡'));
          setException(undefined);
        }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text>{target?.orderNo} · {target?.serviceName}</Text>
          <Select style={{ width: '100%' }} value={workerId} onChange={setWorkerId}
            options={currentIds.map(id => ({
              value: id, label: (members.find(member => member.assigneeId === id)?.assigneeName ?? target?.technicianName) + ' #' + id,
            }))} />
          {replacing && <Select style={{ width: '100%' }} placeholder={translate('选择接替人员')}
            value={replacementId} onChange={setReplacementId} loading={replacements.isLoading}
            options={replacements.data?.filter(person => !currentIds.includes(person.id) &&
              workerIdentities(person.role).includes(isDesign ? 'DESIGNER' : 'TECHNICIAN'))
              .map(person => ({ value: person.id, label: person.name + ' #' + person.id }))} />}
          <Input.TextArea maxLength={200} value={reason} onChange={event => setReason(event.target.value)}
            placeholder={translate('填写原因')} />
        </Space>
      </Modal>
      {/* 派单 */}
      <Modal title={translate('指定项目经理')} open={!!managerTarget} onCancel={() => setManagerTarget(null)}
        confirmLoading={managerMutation.isPending} okButtonProps={{ disabled: !selectedManager }}
        onOk={() => {
          if (!managerTarget || !selectedManager) return;
          void managerMutation.mutateAsync({ id: managerTarget.id, projectManagerId: selectedManager }).then(() => {
            message.success(translate('项目经理已指定'));
            setManagerTarget(null);
          });
        }}>
        <Select style={{ width: '100%' }} showSearch optionFilterProp="label" loading={managers.isLoading}
          placeholder={translate('选择项目经理')} value={selectedManager} onChange={setSelectedManager}
          options={(managers.data ?? []).map(person => ({ value: person.id, label: person.name }))} />
      </Modal>
      <Modal
        title={
          <Space>
            <UserSwitchOutlined />
            {constructionAssignment ? translate('派施工任务') : designAssignment ? translate('派设计师') : translate('派技师')} · {assignTarget?.orderNo}
          </Space>
        }
        open={!!assignTarget}
        okText={translate('确认派单')}
        okButtonProps={{ disabled: constructionAssignment ? !selectedTeam.length : !selectedTech, loading: assignMutation.isPending }}
        onOk={() => void handleAssign()}
        onCancel={() => {
          setAssignTarget(null);
          setSelectedTech(undefined);
          setSelectedTeam([]);
        }}
        destroyOnClose
      >
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Text type="secondary">
            {assignTarget?.serviceName} · {assignTarget?.city} · {assignTarget?.address}
          </Text>
          {!designAssignment && assignTarget?.requiredSkills.length ? (
            <Space size={4} wrap>
              <Text type="secondary">{translate('技能要求：')}</Text>
              {assignTarget.requiredSkills.map((skill) => (
                <Tag key={skill} bordered={false} color="blue">
                  {skill}
                </Tag>
              ))}
              <Text type="secondary" style={{ fontSize: 12 }}>
                {translate('候选人员须具备全部所需技能')}
              </Text>
            </Space>
          ) : (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {translate('该服务项目未配置技能要求，可派给任意可接单人员')}
            </Text>
          )}
          <Space.Compact block>
            <Select<number | number[]>
              mode={constructionAssignment ? 'multiple' : undefined}
              showSearch
              placeholder={translate('选择 {0} 可接单人员', [assignTarget?.city ?? ''])}
              style={{ flex: '1 1 0', minWidth: 0 }}
              loading={techniciansQuery.isLoading}
              value={constructionAssignment ? selectedTeam : selectedTech}
              onChange={(value) => {
                if (Array.isArray(value)) setSelectedTeam(value);
                else setSelectedTech(value);
              }}
              optionFilterProp="label"
              notFoundContent={
                assignTarget?.requiredSkills.length
                  ? translate('该城市暂无具备「{0}」技能的技师', [assignTarget.requiredSkills.join('、')])
                  : translate('该城市暂无可接单人员')
              }
              options={eligibleWorkers.map((tech) => ({
                value: tech.id,
                label: `[${designAssignment ? translate('设计师') : translate('技师')}] ${tech.name}  ★${tech.rating.toFixed(1)}${
                  tech.skills.length ? `  ${tech.skills.join(' / ')}` : ''
                }`,
              }))}
            />
            <Button icon={<RobotOutlined />} onClick={suggestTechnician} style={{ flex: 'none' }}>
              {translate('智能推荐')}
            </Button>
          </Space.Compact>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {translate('仅显示订单所在城市、具备全部所需技能的候选人员。')}
          </Text>
        </Space>
      </Modal>
    </PageContainer>
  );
}
