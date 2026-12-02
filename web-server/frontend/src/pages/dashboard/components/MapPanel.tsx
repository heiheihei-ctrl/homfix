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
import type { EChartsOption } from 'echarts';
import dayjs, { type Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import type { RegionDistribution } from '@/api/dashboard';
import { useOrders, usePayments, type Order } from '@/api/modules';
import EChart from '@/components/EChart';
import AmapOrderMap from './AmapOrderMap';
import { echarts } from '@/lib/echarts';
import malaysiaGeo from '@/assets/geo/malaysia-states.json';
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

// 注册马来西亚地图（16 个州 / 联邦直辖区）
echarts.registerMap('malaysia', malaysiaGeo as unknown as Parameters<typeof echarts.registerMap>[1]);

/** 订单状态对应的地图气泡 / 图例颜色 */
const STATUS_COLOR: Record<OrderStatus, string> = {
  PENDING: '#faad14',
  PROCESSING: '#1677ff',
  COMPLETED: '#52c41a',
  CANCELLED: '#8c8c8c',
};

/** 地图配色梯度：州内订单越多颜色越深 */
const COLOR_SCALE = ['#eef3fa', '#dbe8f7', '#bed5ef', '#98bce4', '#6f9dd5', '#477ec4'];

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
  const radius = 0.012 + (seed % 7) * 0.007;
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
    { key: 'before', label: '上门前', photos: readPhotos(wall.before) },
    { key: 'during', label: '维修中', photos: readPhotos(wall.during) },
    { key: 'after', label: '完工后', photos: readPhotos(wall.after) },
  ].filter((group) => group.photos.length);
  const photoCount = photoGroups.reduce((sum, group) => sum + group.photos.length, 0);

  const payments = paymentsQuery.data?.list ?? [];

  return (
    <Drawer
      open
      width={560}
      title="订单全息档案"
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
          <Descriptions.Item label="用户">{order.customerName}</Descriptions.Item>
          <Descriptions.Item label="手机号">{order.phone}</Descriptions.Item>
          <Descriptions.Item label="归属业务中心">{order.city}</Descriptions.Item>
          <Descriptions.Item label="服务项目">
            <Space size={6} wrap>
              <span>{order.serviceName}</span>
              <Tag bordered={false} color={SERVICE_CATEGORY[order.category]?.color}>
                {SERVICE_CATEGORY[order.category]?.label ?? order.category}
              </Tag>
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label="服务地址">{order.address}</Descriptions.Item>
          <Descriptions.Item label="预约时间">
            {order.scheduledAt ? dayjs(order.scheduledAt).format('YYYY-MM-DD HH:mm') : '待确认'}
          </Descriptions.Item>
          <Descriptions.Item label="服务师傅">
            {order.technicianName ?? <Text type="secondary">未派单</Text>}
          </Descriptions.Item>
          <Descriptions.Item label="合同金额">
            <Text strong>{formatCurrency(order.amount, 2)}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="下单时间">
            {dayjs(order.createdAt).format('YYYY-MM-DD HH:mm:ss')}
          </Descriptions.Item>
        </Descriptions>

        {/* 订单流程 */}
        <div>
          <Text strong style={{ fontSize: 14 }}>
            订单流程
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
              订单已取消 · {dayjs(order.updatedAt).format('YYYY-MM-DD HH:mm')}
            </div>
          ) : (
            <Steps
              direction="vertical"
              size="small"
              current={stepIndex}
              style={{ marginTop: 12 }}
              items={[
                {
                  title: '预约上门',
                  description: dayjs(order.createdAt).format('YYYY-MM-DD HH:mm'),
                },
                {
                  title: '派单完成',
                  description: order.technicianName
                    ? `师傅：${order.technicianName}`
                    : '等待客服派单',
                },
                {
                  title: '施工中',
                  description:
                    order.status === 'PROCESSING'
                      ? '师傅正在现场施工'
                      : order.status === 'COMPLETED'
                        ? '施工已完成'
                        : '等待开工',
                },
                {
                  title: '已完成',
                  description:
                    order.status === 'COMPLETED'
                      ? dayjs(order.updatedAt).format('YYYY-MM-DD HH:mm')
                      : '待验收',
                },
              ]}
            />
          )}
        </div>

        {/* 施工照片档案墙 */}
        <div>
          <Space size={8}>
            <Text strong style={{ fontSize: 14 }}>
              施工照片档案墙
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {photoCount ? `${photoCount} 张` : '暂无照片'}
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
              暂无施工照片，师傅在 App 上传「上门前 / 维修中 / 完工后」照片后会展示在这里。
            </div>
          )}
        </div>

        {/* 财务流水 */}
        <div>
          <Space size={8}>
            <Text strong style={{ fontSize: 14 }}>
              财务流水
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {canViewFinance ? `共 ${paymentsQuery.data?.total ?? 0} 笔` : '当前角色无财务查看权限'}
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
                暂无收款流水。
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
            查看该城市订单 <RightOutlined style={{ fontSize: 10 }} />
          </Button>
          <Button onClick={onClose}>关闭</Button>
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
  const chartRef = useRef<echarts.ECharts | null>(null);
  const mapControls = useRef<{ zoomIn(): void; zoomOut(): void; reset(): void } | null>(null);
  const setMapControls = useCallback((controls: typeof mapControls.current) => {
    mapControls.current = controls;
  }, []);
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [cityFilter, setCityFilter] = useState<string>();
  const [detail, setDetail] = useState<Order | null>(null);

  const ordersQuery = useOrders({ page: 1, pageSize: 100 });
  const orders = ordersQuery.data?.list ?? [];

  const regionMap = useMemo(
    () => new Map(data.map((item) => [item.cityName, item])),
    [data],
  );

  const cityOptions = useMemo(
    () =>
      data.map((item) => ({
        label: `${item.cityName}业务中心`,
        value: item.cityName,
      })),
    [data],
  );

  const baseOrders = useMemo(() => {
    const start = dateRange?.[0]?.startOf('day');
    const end = dateRange?.[1]?.endOf('day');
    return orders.filter((order) => {
      if (cityFilter && order.city !== cityFilter) return false;
      if (start || end) {
        const createdAt = dayjs(order.createdAt);
        if (start && createdAt.isBefore(start)) return false;
        if (end && createdAt.isAfter(end)) return false;
      }
      return true;
    });
  }, [orders, cityFilter, dateRange]);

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
        if (!region) return [];
        return [
          {
            name: order.orderNo,
            value: jitterCoord(region.coord, order.id),
            order,
            itemStyle: { color: STATUS_COLOR[order.status] },
          },
        ];
      }),
    [filteredOrders, regionMap],
  );

  /** 按州统计筛选后的订单数，用于地图底色 */
  const stateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    filteredOrders.forEach((order) => {
      const region = regionMap.get(order.city);
      if (!region) return;
      counts.set(region.state, (counts.get(region.state) ?? 0) + 1);
    });
    return counts;
  }, [filteredOrders, regionMap]);

  const option = useMemo<EChartsOption>(() => {
    const maxCount = Math.max(...stateCounts.values(), 1);
    const regions = [...stateCounts.entries()].map(([state, count]) => {
      const ratio = count / maxCount;
      const colorIndex = Math.min(
        COLOR_SCALE.length - 1,
        Math.floor(ratio * COLOR_SCALE.length),
      );
      return { name: state, itemStyle: { areaColor: COLOR_SCALE[colorIndex] } };
    });

    return {
      animationDuration: 400,
      tooltip: {
        trigger: 'item',
        borderWidth: 0,
        backgroundColor: 'rgba(255,255,255,.97)',
        textStyle: { color: '#1f1f1f', fontSize: 12 },
        extraCssText:
          'box-shadow:0 8px 24px rgba(0,21,41,.16);border-radius:10px;padding:10px 12px;',
        formatter: (params: unknown) => {
          const payload = params as { name?: string; data?: MarkerItem };
          const order = payload.data?.order;
          if (order) {
            return [
              `<b>${order.orderNo}</b>`,
              `${order.customerName} · ${order.serviceName}`,
              `状态：${ORDER_STATUS[order.status]?.label ?? order.status}`,
              `金额：${formatCurrency(order.amount, 2)}`,
              `<span style="color:#8c8c8c">点击查看订单全息档案</span>`,
            ].join('<br/>');
          }
          return `${payload.name ?? ''}<br/>订单数：${stateCounts.get(payload.name ?? '') ?? 0}`;
        },
      },
      geo: {
        map: 'malaysia',
        // 支持滚轮缩放 + 拖拽平移
        roam: true,
        scaleLimit: { min: 1, max: 12 },
        zoom: 1.15,
        layoutCenter: ['50%', '52%'],
        layoutSize: '100%',
        itemStyle: { areaColor: '#eef3fa', borderColor: '#a8c7ea', borderWidth: 1 },
        label: { show: true, fontSize: 9, color: '#6b87a3' },
        emphasis: {
          itemStyle: { areaColor: '#dbe8f7' },
          label: { show: true, color: '#0b2b4a', fontWeight: 600 },
        },
        regions,
      },
      series: [
        {
          name: '订单',
          type: 'scatter',
          coordinateSystem: 'geo',
          geoIndex: 0,
          data: markers,
          symbolSize: 11,
          itemStyle: {
            borderColor: '#fff',
            borderWidth: 2,
            shadowBlur: 6,
            shadowColor: 'rgba(0,0,0,.18)',
          },
          emphasis: { scale: 1.8 },
        },
      ],
    };
  }, [markers, stateCounts]);

  /** 以当前缩放级别为基准缩放 */
  const zoomBy = useCallback((factor: number) => {
    if (mapControls.current) {
      if (factor > 1) mapControls.current.zoomIn();
      else mapControls.current.zoomOut();
      return;
    }
    const chart = chartRef.current;
    if (!chart) return;
    const geoOption = (chart.getOption() as { geo?: Array<{ zoom?: number }> }).geo;
    const current = Number(geoOption?.[0]?.zoom ?? 1);
    const next = Math.min(12, Math.max(1, current * factor));
    chart.setOption({ geo: { zoom: next } });
  }, []);

  const resetView = useCallback(() => {
    if (mapControls.current) return mapControls.current.reset();
    chartRef.current?.dispatchAction({ type: 'restore' });
    chartRef.current?.setOption(option);
  }, [option]);

  const resetFilters = (): void => {
    setStatusFilter('ALL');
    setDateRange(null);
    setCityFilter(undefined);
  };

  const statusSegments = [
    { label: `全部 ${statusCounts.ALL}`, value: 'ALL' },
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
                <span>客户与服务地图</span>
                <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
                  支持滚轮缩放 · 拖拽平移 · 点击气泡查看订单档案
                </Text>
              </Space>
            }
            extra={
              <Text type="secondary" style={{ fontSize: 12 }}>
                共 {formatNumber(filteredOrders.length)} 单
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
                筛选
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
                value={cityFilter}
                onChange={(value) => setCityFilter(value)}
                options={cityOptions}
                placeholder="全部业务中心"
                style={{ minWidth: 170 }}
              />
              <Button size="small" onClick={resetFilters}>
                重置
              </Button>
            </div>

            <div style={{ position: 'relative' }}>
              <EChart
                option={option}
                height={480}
                style={{ borderRadius: 8 }}
                onReady={(chart) => {
                  chartRef.current = chart;
                  chart.on('click', (params) => {
                    const payload = params as { componentType?: string; data?: MarkerItem };
                    chart.dispatchAction({ type: 'hideTip' });
                    if (payload.componentType === 'series' && payload.data?.order) {
                      setDetail(payload.data.order);
                    }
                  });
                }}
              />

              <AmapOrderMap markers={markers} onSelect={setDetail} onControls={setMapControls} />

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
                  title="放大"
                />
                <Button
                  size="small"
                  icon={<MinusOutlined />}
                  onClick={() => zoomBy(1 / 1.35)}
                  title="缩小"
                />
                <Button
                  size="small"
                  icon={<ReloadOutlined />}
                  onClick={resetView}
                  title="重置视图"
                />
                <Button
                  size="small"
                  icon={<CompressOutlined />}
                  onClick={() => {
                    setStatusFilter('ALL');
                    setCityFilter(undefined);
                    setDateRange(null);
                  }}
                  title="重置筛选"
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
            title="订单状态分布"
            extra={
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatNumber(filteredOrders.length)} 单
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
                城市订单排行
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
                      <Text strong>{item.orderCount} 单</Text>
                    </div>
                  ))}
                {!filteredOrders.length && (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    暂无订单数据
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
              点击地图上的彩色气泡，查看该订单的客户信息、履约流程、施工照片与财务流水。
            </div>
          </Card>
        </Col>
      </Row>

      {detail && <OrderArchiveDrawer order={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
