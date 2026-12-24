import { translate } from '@/i18n';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Image,
  List,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Steps,
  Tag,
  Typography,
} from 'antd';
import {
  CompressOutlined,
  MinusOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import type { RegionDistribution } from '@/api/dashboard';
import { useBusinessCenters, useOrders, usePayments, type Order } from '@/api/modules';
import AmapOrderMap from './AmapOrderMap';
import {
  ORDER_STATUS,
  ORDER_STATUS_OPTIONS,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  SERVICE_CATEGORY,
  type OrderStatus,
} from '@/constants/enums';
import { useAuthStore } from '@/stores/auth';
import { formatCurrency, formatNumber } from '@/utils/format';

const { Text } = Typography;
const { RangePicker } = DatePicker;

/** 订单状态对应的地图气泡 / 图例颜色 */
const STATUS_COLOR: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: '#d48806',
  PENDING: '#faad14',
  PROCESSING: '#1677ff',
  COMPLETED: '#52c41a',
  CANCELLED: '#8c8c8c',
};

interface MarkerItem {
  name: string;
  value: [number, number];
  order: Order;
  itemStyle: { color: string };
}

/** 带确定偏移的坐标，避免同城订单气泡完全重叠 */
function jitterCoord(
  coord: [number, number],
  seed: number,
): [number, number] {
  const angle = ((seed * 137.508) % 360) * (Math.PI / 180);
  const radius = 0.001 + (seed % 7) * 0.0004;
  return [coord[0] + Math.cos(angle) * radius, coord[1] + Math.sin(angle) * radius * 0.7];
}

function readPhotos(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** 右侧订单全息档案 */
function OrderArchiveDrawer({
  order,
  onClose,
}: {
  order: Order;
  onClose: () => void;
}): JSX.Element {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role);
  const canViewFinance = !!role && ['admin', 'manager', 'finance'].includes(role);
  const paymentsQuery = usePayments(
    { page: 1, pageSize: 10, keyword: order.orderNo },
    canViewFinance,
  );

  const cancelled = order.status === 'CANCELLED';
  const stepIndex =
    order.status === 'COMPLETED'
      ? 3
      : order.status === 'PROCESSING'
        ? 2
        : order.technicianName
          ? 1
          : 0;

  const mobileData = (order.mobileData ?? {}) as {
    photoWall?: { before?: unknown; during?: unknown; after?: unknown };
  };
  const wall = mobileData.photoWall ?? {};
  const photoGroups = [
    { key: 'before', label: translate('上门前'), photos: readPhotos(wall.before) },
    { key: 'during', label: translate('维修中'), photos: readPhotos(wall.during) },
    { key: 'after', label: translate('完工后'), photos: readPhotos(wall.after) },
  ].filter((group) => group.photos.length);
  const photoCount = photoGroups.reduce((sum, group) => sum + group.photos.length, 0);

  const payments = paymentsQuery.data?.list ?? [];

  return (
    <Drawer
      open
      width={560}
      title={translate('订单全息档案')}
      onClose={onClose}
      destroyOnHidden
      styles={{ body: { paddingTop: 12 } }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        {/* 订单概览 */}
        <div>
          <Space size={8} wrap>
            <Text strong style={{ fontSize: 18 }}>
              {order.orderNo}
            </Text>
            <Tag color={ORDER_STATUS[order.status]?.color} bordered={false}>
              {ORDER_STATUS[order.status]?.label ?? order.status}
            </Tag>
          </Space>
          <div style={{ marginTop: 6 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {order.customerName} · {order.serviceName} · {order.city}
            </Text>
          </div>
        </div>

        <Descriptions bordered size="small" column={1} labelStyle={{ width: 120 }}>
          <Descriptions.Item label={translate('用户')}>{order.customerName}</Descriptions.Item>
          <Descriptions.Item label={translate('手机号')}>{order.phone}</Descriptions.Item>
          <Descriptions.Item label={translate('归属业务中心')}>{order.city}</Descriptions.Item>
          <Descriptions.Item label={translate('服务项目')}>
            <Space size={6} wrap>
              <span>{order.serviceName}</span>
              <Tag bordered={false} color={SERVICE_CATEGORY[order.category]?.color}>
                {SERVICE_CATEGORY[order.category]?.label ?? order.category}
              </Tag>
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label={translate('服务地址')}>{order.address}</Descriptions.Item>
          <Descriptions.Item label={translate('预约时间')}>
            {order.scheduledAt ? dayjs(order.scheduledAt).format('YYYY-MM-DD HH:mm') : translate('待确认')}
          </Descriptions.Item>
          <Descriptions.Item label={translate('服务师傅')}>
            {order.technicianName ?? <Text type="secondary">{translate('未派单')}</Text>}
          </Descriptions.Item>
          <Descriptions.Item label={translate('合同金额')}>
            <Text strong>{formatCurrency(order.amount, 2)}</Text>
          </Descriptions.Item>
          <Descriptions.Item label={translate('下单时间')}>
            {dayjs(order.createdAt).format('YYYY-MM-DD HH:mm:ss')}
          </Descriptions.Item>
        </Descriptions>

        {/* 订单流程 */}
        <div>
          <Text strong style={{ fontSize: 14 }}>
            {translate('订单流程')}
          </Text>
          {cancelled ? (
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                background: '#fff1f0',
                borderRadius: 8,
                color: '#cf1322',
                fontSize: 13,
              }}
            >
              {translate('订单已取消 ·')} {dayjs(order.updatedAt).format('YYYY-MM-DD HH:mm')}
            </div>
          ) : (
            <Steps
              direction="vertical"
              size="small"
              current={stepIndex}
              style={{ marginTop: 12 }}
              items={[
                {
                  title: translate('预约上门'),
                  description: dayjs(order.createdAt).format('YYYY-MM-DD HH:mm'),
                },
                {
                  title: translate('派单完成'),
                  description: order.technicianName
                    ? translate('师傅：{0}', [order.technicianName])
                    : translate('等待客服派单'),
                },
                {
                  title: translate('施工中'),
                  description:
                    order.status === 'PROCESSING'
                      ? translate('师傅正在现场施工')
                      : order.status === 'COMPLETED'
                        ? translate('施工已完成')
                        : translate('等待开工'),
                },
                {
                  title: translate('已完成'),
                  description:
                    order.status === 'COMPLETED'
                      ? dayjs(order.updatedAt).format('YYYY-MM-DD HH:mm')
                      : translate('待验收'),
                },
              ]}
            />
          )}
        </div>

        {/* 施工照片档案墙 */}
        <div>
          <Space size={8}>
            <Text strong style={{ fontSize: 14 }}>
              {translate('施工照片档案墙')}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {photoCount ? translate('{0} 张', [photoCount]) : translate('暂无照片')}
            </Text>
          </Space>
          {photoCount ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
              {photoGroups.map((group) => (
                <div key={group.key}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {group.label}
                  </Text>
                  <Image.PreviewGroup>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                      {group.photos.map((photo) => (
                        <Image
                          key={photo}
                          src={photo}
                          width={84}
                          height={84}
                          style={{ objectFit: 'cover', borderRadius: 8 }}
                        />
                      ))}
                    </div>
                  </Image.PreviewGroup>
                </div>
              ))}
            </div>
          ) : (
            <div
              style={{
                marginTop: 10,
                padding: '14px 12px',
                background: '#fafafa',
                borderRadius: 8,
                fontSize: 12,
                color: '#8c8c8c',
              }}
            >
              {translate('暂无施工照片，师傅在 App 上传「上门前 / 维修中 / 完工后」照片后会展示在这里。')}
            </div>
          )}
        </div>

        {/* 财务流水 */}
        <div>
          <Space size={8}>
            <Text strong style={{ fontSize: 14 }}>
              {translate('财务流水')}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {canViewFinance ? translate('共 {0} 笔', [paymentsQuery.data?.total ?? 0]) : translate('当前角色无财务查看权限')}
            </Text>
          </Space>
          {canViewFinance &&
            (payments.length ? (
              <List
                loading={paymentsQuery.isFetching}
                dataSource={payments}
                style={{ marginTop: 8 }}
                renderItem={(payment) => (
                  <List.Item style={{ padding: '10px 0' }}>
                    <div style={{ width: '100%' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <Space size={6} wrap>
                          <Text style={{ fontSize: 13 }}>{payment.receiptNo}</Text>
                          <Tag color={PAYMENT_STATUS[payment.status]?.color} bordered={false}>
                            {PAYMENT_STATUS[payment.status]?.label ?? payment.status}
                          </Tag>
                        </Space>
                        <Text strong>{formatCurrency(payment.amount, 2)}</Text>
                      </div>
                      <div style={{ marginTop: 2, fontSize: 12, color: '#8c8c8c' }}>
                        {PAYMENT_METHOD[payment.method]?.label ?? payment.method} ·{' '}
                        {dayjs(payment.paidAt).format('YYYY-MM-DD HH:mm')}
                      </div>
                    </div>
                  </List.Item>
                )}
              />
            ) : (
              <div
                style={{
                  marginTop: 10,
                  padding: '14px 12px',
                  background: '#fafafa',
                  borderRadius: 8,
                  fontSize: 12,
                  color: '#8c8c8c',
                }}
              >
                {translate('暂无收款流水。')}
              </div>
            ))}
        </div>

        <Space size={8}>
          <Button
            type="primary"
            ghost
            onClick={() => {
              onClose();
              navigate(`/orders/list?city=${encodeURIComponent(order.city)}`);
            }}
          >
            {translate('查看该城市订单')} <RightOutlined style={{ fontSize: 10 }} />
          </Button>
          <Button onClick={onClose}>{translate('关闭')}</Button>
        </Space>
      </div>
    </Drawer>
  );
}

interface Props {
  data: RegionDistribution[];
  loading?: boolean;
}

/**
 * 客户与服务地图
 * - 地图上方提供状态 / 日期 / 业务中心筛选
 * - 订单以彩色气泡落在城市坐标上，点击气泡打开右侧「订单全息档案」
 */
export default function MapPanel({ data, loading = false }: Props): JSX.Element {
  const mapControls = useRef<{ zoomIn(): void; zoomOut(): void; reset(): void } | null>(null);
  const setMapControls = useCallback((controls: typeof mapControls.current) => {
    mapControls.current = controls;
  }, []);
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [centerFilter, setCenterFilter] = useState<number>();
  const [detail, setDetail] = useState<Order | null>(null);

  const ordersQuery = useOrders({ page: 1, pageSize: 100 });
  const orders = ordersQuery.data?.list ?? [];
  const role = useAuthStore((state) => state.user?.role);
  const centersQuery = useBusinessCenters(role === 'admin' || role === 'manager');
  const centers = centersQuery.data;
  const selectedCenter = centers?.find((center) => center.id === centerFilter);

  const regionMap = useMemo(
    () => new Map(data.map((item) => [item.cityName, item])),
    [data],
  );

  const centerOptions = centers?.map((center) => ({ label: center.name, value: center.id }));
  const selectedCoordinates = useMemo<[number, number] | undefined>(() => {
    if (!selectedCenter?.longitude || !selectedCenter.latitude) return undefined;
    return [selectedCenter.longitude, selectedCenter.latitude];
  }, [selectedCenter]);

  const baseOrders = useMemo(() => {
    const start = dateRange?.[0]?.startOf('day');
    const end = dateRange?.[1]?.endOf('day');
    return orders.filter((order) => {
      if (selectedCenter) {
        const orderCenterId = order.mobileData?.centerId;
        if (typeof orderCenterId === 'string' || typeof orderCenterId === 'number') {
          if (String(orderCenterId) !== String(selectedCenter.id)) return false;
        } else if (
          order.city !== selectedCenter.city ||
          centers?.filter((center) => center.city === order.city).length !== 1
        ) {
          return false;
        }
      }
      if (start || end) {
        const createdAt = dayjs(order.createdAt);
        if (start && createdAt.isBefore(start)) return false;
        if (end && createdAt.isAfter(end)) return false;
      }
      return true;
    });
  }, [orders, centers, selectedCenter, dateRange]);

  const filteredOrders = useMemo(
    () =>
      statusFilter === 'ALL'
        ? baseOrders
        : baseOrders.filter((order) => order.status === statusFilter),
    [baseOrders, statusFilter],
  );

  /** 各状态数量（随业务中心 / 日期筛选联动，用于筛选项计数） */
  const statusCounts = useMemo(() => {
    const counts: Record<'ALL' | OrderStatus, number> = {
      ALL: baseOrders.length,
      AWAITING_PAYMENT: 0,
      PENDING: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    baseOrders.forEach((order) => {
      counts[order.status] += 1;
    });
    return counts;
  }, [baseOrders]);

  const markers = useMemo<MarkerItem[]>(
    () =>
      filteredOrders.flatMap((order) => {
        const region = regionMap.get(order.city);
        const centerId = order.mobileData?.centerId;
        const center = centers?.find((item) => String(item.id) === String(centerId));
        const location = order.mobileData as { longitude?: number; latitude?: number } | undefined;
        const coord: [number, number] | undefined =
          typeof location?.longitude === 'number' && typeof location.latitude === 'number'
            ? [location.longitude, location.latitude]
            : center?.longitude && center.latitude
              ? [center.longitude, center.latitude]
              : region?.coord;
        if (!coord || coord[0] < 113.7 || coord[0] > 114.7 || coord[1] < 22.4 || coord[1] > 22.9) {
          return [];
        }
        return [
          {
            name: order.orderNo,
            value: location?.longitude && location?.latitude ? coord : jitterCoord(coord, order.id),
            order,
            itemStyle: { color: STATUS_COLOR[order.status] },
          },
        ];
      }),
    [filteredOrders, regionMap, centers],
  );

  const zoomBy = useCallback((factor: number) => {
    if (factor > 1) mapControls.current?.zoomIn();
    else mapControls.current?.zoomOut();
  }, []);

  const resetView = useCallback(() => mapControls.current?.reset(), []);

  const resetFilters = (): void => {
    setStatusFilter('ALL');
    setDateRange(null);
    setCenterFilter(undefined);
  };

  const statusSegments = [
    { label: translate('全部 {0}', [statusCounts.ALL]), value: 'ALL' },
    ...ORDER_STATUS_OPTIONS.filter((item) => item.value !== 'CANCELLED').map((item) => ({
      label: `${item.label} ${statusCounts[item.value]}`,
      value: item.value,
    })),
  ];

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={17}>
          <Card
            variant="borderless"
            loading={loading}
            title={
              <Space size={8} wrap>
                <span>{translate('客户与服务地图')}</span>
                <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
                  {translate('支持滚轮缩放 · 拖拽平移 · 点击气泡查看订单档案')}
                </Text>
              </Space>
            }
            extra={
              <Text type="secondary" style={{ fontSize: 12 }}>
                {translate('共')} {formatNumber(filteredOrders.length)} {translate('单')}
              </Text>
            }
            styles={{ body: { padding: '14px 16px 16px' } }}
          >
            {/* 地图筛选 */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <Text type="secondary" style={{ fontSize: 12 }}>
                {translate('筛选')}
              </Text>
              <Segmented
                size="small"
                value={statusFilter}
                onChange={(value) => setStatusFilter(value as 'ALL' | OrderStatus)}
                options={statusSegments}
              />
              <RangePicker
                size="small"
                value={dateRange}
                onChange={(values) =>
                  setDateRange(
                    values && values[0] && values[1] ? [values[0], values[1]] : null,
                  )
                }
                allowClear
              />
              <Select
                size="small"
                allowClear
                value={selectedCenter?.id}
                onChange={setCenterFilter}
                options={centerOptions}
                loading={centersQuery.isLoading}
                placeholder={translate('全部业务中心')}
                style={{ minWidth: 170 }}
              />
              <Button size="small" onClick={resetFilters}>
                {translate('重置')}
              </Button>
            </div>

            <div style={{ position: 'relative', height: 480, background: '#f7f9fc', borderRadius: 8 }}>
              <AmapOrderMap
                markers={markers}
                focus={selectedCoordinates}
                onSelect={setDetail}
                onControls={setMapControls}
              />

              {/* 右下角：缩放控件 */}
              <div
                style={{
                  position: 'absolute',
                  right: 12,
                  bottom: 12,
                  zIndex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => zoomBy(1.35)}
                  title={translate('放大')}
                />
                <Button
                  size="small"
                  icon={<MinusOutlined />}
                  onClick={() => zoomBy(1 / 1.35)}
                  title={translate('缩小')}
                />
                <Button
                  size="small"
                  icon={<ReloadOutlined />}
                  onClick={resetView}
                  title={translate('重置视图')}
                />
                <Button
                  size="small"
                  icon={<CompressOutlined />}
                  onClick={() => {
                    setStatusFilter('ALL');
                    setCenterFilter(undefined);
                    setDateRange(null);
                  }}
                  title={translate('重置筛选')}
                />
              </div>

              {/* 左下角：状态图例 */}
              <div
                style={{
                  position: 'absolute',
                  left: 12,
                  bottom: 12,
                  zIndex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '7px 12px',
                  background: 'rgba(255,255,255,.94)',
                  borderRadius: 8,
                  boxShadow: '0 4px 14px rgba(0,21,41,.08)',
                  pointerEvents: 'none',
                }}
              >
                {ORDER_STATUS_OPTIONS.map((item) => (
                  <span
                    key={item.value}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: STATUS_COLOR[item.value],
                      }}
                    />
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {item.label}
                    </Text>
                  </span>
                ))}
              </div>
            </div>
          </Card>
        </Col>

        {/* 右侧：订单状态分布 + 城市排行 */}
        <Col xs={24} lg={7}>
          <Card
            variant="borderless"
            title={translate('订单状态分布')}
            extra={
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatNumber(filteredOrders.length)} {translate('单')}
              </Text>
            }
            styles={{ body: { padding: '12px 16px 16px' } }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {ORDER_STATUS_OPTIONS.map((item) => {
                const count = filteredOrders.filter((order) => order.status === item.value).length;
                const percent =
                  filteredOrders.length === 0
                    ? 0
                    : Math.round((count / filteredOrders.length) * 100);
                return (
                  <div key={item.value}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Space size={6}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: STATUS_COLOR[item.value],
                            display: 'inline-block',
                          }}
                        />
                        <Text style={{ fontSize: 13 }}>{item.label}</Text>
                      </Space>
                      <Text strong>{formatNumber(count)}</Text>
                    </div>
                    <Progress
                      percent={percent}
                      showInfo={false}
                      size="small"
                      strokeColor={STATUS_COLOR[item.value]}
                    />
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 18 }}>
              <Text strong style={{ fontSize: 13 }}>
                {translate('城市订单排行')}
              </Text>
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data
                  .map((item) => ({
                    ...item,
                    orderCount: filteredOrders.filter((order) => order.city === item.cityName)
                      .length,
                  }))
                  .filter((item) => item.orderCount > 0)
                  .sort((a, b) => b.orderCount - a.orderCount)
                  .slice(0, 5)
                  .map((item, index) => (
                    <div
                      key={item.cityName}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}
                    >
                      <Space size={6}>
                        <Text type="secondary">{index + 1}</Text>
                        <Text>{item.cityName}</Text>
                      </Space>
                      <Text strong>{item.orderCount} {translate('单')}</Text>
                    </div>
                  ))}
                {!filteredOrders.length && (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {translate('暂无订单数据')}
                  </Text>
                )}
              </div>
            </div>

            <div
              style={{
                marginTop: 18,
                padding: '10px 12px',
                background: '#f7f9fc',
                borderRadius: 8,
                fontSize: 12,
                color: '#8c8c8c',
              }}
            >
              {translate('点击地图上的彩色气泡，查看该订单的客户信息、履约流程、施工照片与财务流水。')}
            </div>
          </Card>
        </Col>
      </Row>

      {detail && <OrderArchiveDrawer order={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
