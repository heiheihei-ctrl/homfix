import { translate } from '@/i18n';
import { useMemo } from 'react';
import { Alert, Button, Card, Col, List, Row, Space, Table, Tag, Typography } from 'antd';
import {
  AccountBookOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  RightOutlined,
  RiseOutlined,
  TeamOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import {
  useDashboardStats,
  useDashboardTodo,
  useDashboardTrend,
  useRegionDistribution,
} from '@/api/dashboard';
import EChart from '@/components/EChart';
import { useAuthStore } from '@/stores/auth';
import { formatCurrency, formatNumber } from '@/utils/format';
import { ORDER_STATUS, type OrderStatus } from '@/constants/enums';
import StatCard from './components/StatCard';
import MapPanel from './components/MapPanel';

const { Title, Text } = Typography;

export default function DashboardPage(): JSX.Element {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const statsQuery = useDashboardStats();
  const trendQuery = useDashboardTrend();
  const todoQuery = useDashboardTodo();
  // 城市分布接口仅对 admin/manager/finance 开放，避免低权限账号触发 403
  const canViewRegions = !!user && ['admin', 'manager', 'finance'].includes(user.role);
  const regionsQuery = useRegionDistribution(canViewRegions);

  const stats = statsQuery.data;
  const todo = todoQuery.data;
  const loading = statsQuery.isLoading;

  const trendOption = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const rows = params as Array<{ axisValue: string; seriesName: string; value: number }>;
          const date = rows[0]?.axisValue ?? '';
          return [
            `<b>${date}</b>`,
            ...rows.map((row) =>
              row.seriesName === '实收流水'
                ? `${row.seriesName}：${formatCurrency(row.value, 2)}`
                : translate('{0}：{1} 条', [row.seriesName, row.value]),
            ),
          ].join('<br/>');
        },
      },
      legend: { top: 0, right: 0, icon: 'circle', itemWidth: 8, itemHeight: 8 },
      grid: { left: 10, right: 10, top: 34, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: (trendQuery.data ?? []).map((row) => dayjs(row.date).format('MM-DD')),
        axisLine: { lineStyle: { color: '#e5e6eb' } },
        axisLabel: { color: '#8c8c8c', fontSize: 11 },
        axisTick: { show: false },
      },
      yAxis: [
        {
          type: 'value',
          name: translate('线索'),
          nameTextStyle: { fontSize: 10 },
          minInterval: 1,
          splitLine: { lineStyle: { color: '#f0f0f0' } },
          axisLabel: { fontSize: 10, color: '#8c8c8c' },
        },
        {
          type: 'value',
          name: 'RM',
          nameTextStyle: { fontSize: 10 },
          splitLine: { show: false },
          axisLabel: { fontSize: 10, color: '#8c8c8c', formatter: (value: number) => `${Math.round(value / 1000)}K` },
        },
      ],
      series: [
        {
          name: translate('线索'),
          type: 'bar',
          barMaxWidth: 18,
          itemStyle: { color: '#91caff', borderRadius: [4, 4, 0, 0] },
          data: (trendQuery.data ?? []).map((row) => row.leads),
        },
        {
          name: translate('实收流水'),
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: false,
          areaStyle: { opacity: 0.12 },
          itemStyle: { color: '#fa8c16' },
          data: (trendQuery.data ?? []).map((row) => Math.round(row.received)),
        },
      ],
    }),
    [trendQuery.data],
  );

  const todos = [
    { label: translate('待派单订单'), value: todo?.pendingOrders ?? 0, path: '/orders/dispatch', color: '#fa8c16' },
    { label: translate('服务中订单'), value: todo?.processingOrders ?? 0, path: '/orders/processing', color: '#1677ff' },
    { label: translate('待审核师傅'), value: todo?.pendingAudits ?? 0, path: '/staff/audit', color: '#722ed1' },
    { label: translate('待确认收款'), value: todo?.pendingPayments ?? 0, path: '/finance/receipts', color: '#52c41a' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* 页头 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>
            {translate('工作台')}
          </Title>
          <Space size={6} style={{ marginTop: 4 }}>
            <Text type="secondary">
              {user ? `${user.username}，` : ''}{translate('欢迎回来，以下为今日经营概览')}
            </Text>
            {stats && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {translate('· 统计日期')} {stats.statDate}
              </Text>
            )}
          </Space>
        </div>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            void statsQuery.refetch();
            void trendQuery.refetch();
            void todoQuery.refetch();
            if (canViewRegions) void regionsQuery.refetch();
          }}
          loading={statsQuery.isFetching}
        >
          {translate('刷新')}
        </Button>
      </div>

      {/* 接口异常时的兜底提示 */}
      {statsQuery.isError && (
        <Alert
          type="error"
          showIcon
          message={translate('工作台数据加载失败')}
          description={statsQuery.error instanceof Error ? statsQuery.error.message : translate('请稍后重试')}
          action={
            <Button size="small" onClick={() => void statsQuery.refetch()}>
              {translate('重试')}
            </Button>
          }
        />
      )}

      {/* 三个核心指标 */}
      <Row gutter={[20, 20]}>
        <Col xs={24} md={8}>
          <StatCard
            title={translate('总线索数')}
            tip={translate('统计周期内累计登记的客户线索总量')}
            value={stats?.totalLeads ?? 0}
            growth={stats?.leadsGrowth}
            icon={<TeamOutlined />}
            accent="#1677ff"
            footer={translate('今日新增 {0} 条', [formatNumber(stats?.newLeads ?? 0)])}
            loading={loading}
          />
        </Col>
        <Col xs={24} md={8}>
          <StatCard
            title={translate('总合同金额')}
            tip={translate('已签约合同金额累计，单位 RM')}
            value={stats?.totalContractAmount ?? 0}
            prefix="RM"
            growth={stats?.contractGrowth}
            icon={<RiseOutlined />}
            accent="#52c41a"
            footer={translate('累计 {0}K RM', [formatNumber((stats?.totalContractAmount ?? 0) / 1000)])}
            loading={loading}
          />
        </Col>
        <Col xs={24} md={8}>
          <StatCard
            title={translate('今日实收流水')}
            tip={translate('今日已核销到账的款项，单位 RM')}
            value={stats?.todayReceived ?? 0}
            prefix="RM"
            growth={stats?.receivedGrowth}
            icon={<AccountBookOutlined />}
            accent="#fa8c16"
            footer={translate('更新于 {0}', [dayjs(stats?.updatedAt).format('HH:mm')])}
            loading={loading}
          />
        </Col>
      </Row>

      {/* 地图：独占一行，可缩放拖拽 */}
      <MapPanel data={regionsQuery.data ?? []} loading={canViewRegions && regionsQuery.isLoading} />

      {/* 待办 + 趋势 */}
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={8}>
          <Card
            variant="borderless"
            title={translate('待办事项')}
            extra={
              <Text type="secondary" style={{ fontSize: 12 }}>
                {translate('实时')}
              </Text>
            }
            styles={{ body: { padding: '8px 20px 16px' } }}
          >
            <List
              dataSource={todos}
              loading={todoQuery.isLoading}
              split={false}
              renderItem={(item) => (
                <List.Item
                  style={{ padding: '10px 0', cursor: 'pointer' }}
                  onClick={() => navigate(item.path)}
                  extra={
                    <Space size={4}>
                      <Text strong style={{ fontSize: 18, color: item.color }}>
                        {item.value}
                      </Text>
                      <RightOutlined style={{ fontSize: 10, color: '#bfbfbf' }} />
                    </Space>
                  }
                >
                  <Space>
                    <span
                      style={{
                        display: 'inline-flex',
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: `${item.color}1a`,
                        color: item.color,
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 13,
                      }}
                    >
                      <ToolOutlined />
                    </span>
                    <span style={{ fontSize: 13 }}>{item.label}</span>
                  </Space>
                </List.Item>
              )}
            />
            <div style={{ borderTop: '1px solid #f0f0f0', marginTop: 8, paddingTop: 12 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                <ClockCircleOutlined /> {translate('数据更新时间')}{' '}
                {dayjs(stats?.updatedAt ?? new Date()).format('YYYY-MM-DD HH:mm:ss')}
                <br />
                {translate('（每分钟自动刷新）')}
              </Text>
            </div>
          </Card>
        </Col>
        <Col xs={24} xl={16}>
          <Card variant="borderless" title={translate('近 7 天线索与实收')} loading={trendQuery.isLoading}>
            <EChart option={trendOption} height={300} />
          </Card>
        </Col>
      </Row>

      {/* 最新订单 */}
      <Card
        variant="borderless"
        title={translate('最新订单')}
        extra={
          <Button type="link" size="small" onClick={() => navigate('/orders/list')}>
            {translate('查看全部')} <RightOutlined style={{ fontSize: 10 }} />
          </Button>
        }
        styles={{ body: { paddingTop: 8 } }}
      >
        <Table
          rowKey="id"
          size="small"
          loading={todoQuery.isLoading}
          dataSource={todo?.recentOrders ?? []}
          pagination={false}
          scroll={{ x: 760 }}
          columns={[
            { title: translate('订单号'), dataIndex: 'orderNo', width: 140 },
            { title: translate('客户'), dataIndex: 'customerName', width: 150 },
            { title: translate('服务项目'), dataIndex: 'serviceName', width: 160 },
            { title: translate('城市'), dataIndex: 'city', width: 130 },
            {
              title: translate('金额'),
              dataIndex: 'amount',
              width: 110,
              align: 'right',
              render: (value: number) => <Text strong>{formatCurrency(value)}</Text>,
            },
            {
              title: translate('状态'),
              dataIndex: 'status',
              width: 100,
              render: (value: OrderStatus) => (
                <Tag color={ORDER_STATUS[value]?.color} bordered={false}>
                  {ORDER_STATUS[value]?.label ?? value}
                </Tag>
              ),
            },
            {
              title: translate('下单时间'),
              dataIndex: 'createdAt',
              width: 140,
              render: (value: string) => dayjs(value).format('MM-DD HH:mm'),
            },
          ]}
        />
      </Card>
    </div>
  );
}
