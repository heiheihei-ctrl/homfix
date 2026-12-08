import { translate } from '@/i18n';
import { useMemo } from 'react';
import { Card, Col, Row, Statistic, Table, Tag, Typography } from 'antd';
import type { EChartsOption } from 'echarts';
import PageContainer from '@/components/PageContainer';
import EChart from '@/components/EChart';
import { useRevenueReport } from '@/api/modules';
import { SERVICE_CATEGORY, type ServiceCategory } from '@/constants/enums';
import { formatCurrency } from '@/utils/format';

const { Text } = Typography;

export default function RevenueReportPage(): JSX.Element {
  const { data, isLoading } = useRevenueReport();

  const monthlyOption = useMemo<EChartsOption>(() => ({
    tooltip: { trigger: 'axis' },
    legend: { top: 0 },
    grid: { left: 10, right: 20, top: 40, bottom: 10, containLabel: true },
    xAxis: { type: 'category', data: (data?.monthly ?? []).map((row) => row.month) },
    yAxis: { type: 'value', axisLabel: { formatter: (value: number) => `${value / 1000}K` } },
    series: [
      {
        name: translate('合同额'),
        type: 'line',
        smooth: true,
        areaStyle: { opacity: 0.15 },
        data: (data?.monthly ?? []).map((row) => Math.round(row.contract)),
        itemStyle: { color: '#1677ff' },
      },
      {
        name: translate('实收'),
        type: 'line',
        smooth: true,
        data: (data?.monthly ?? []).map((row) => Math.round(row.received)),
        itemStyle: { color: '#52c41a' },
      },
    ],
  }), [data]);

  const categoryOption = useMemo<EChartsOption>(() => ({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 10, right: 30, top: 20, bottom: 10, containLabel: true },
    xAxis: {
      type: 'category',
      data: (data?.byCategory ?? []).map((row) => SERVICE_CATEGORY[row.category]?.label ?? row.category),
      axisLabel: { fontSize: 11 },
    },
    yAxis: { type: 'value', axisLabel: { formatter: (value: number) => `${value / 1000}K` } },
    series: [
      {
        type: 'bar',
        data: (data?.byCategory ?? []).map((row) => Math.round(row.amount)),
        itemStyle: { color: '#fa8c16', borderRadius: [4, 4, 0, 0] },
        barMaxWidth: 36,
      },
    ],
  }), [data]);

  const totalContract = (data?.byCategory ?? []).reduce((sum, row) => sum + row.amount, 0);
  const totalOrders = (data?.byCategory ?? []).reduce((sum, row) => sum + row.orders, 0);

  return (
    <PageContainer title={translate('营收分析')} parents={[translate('数据报表')]} description={translate('合同额、实收趋势与服务类目贡献（近 6 个月）')}>
      <Row gutter={[16, 16]}>
        <Col xs={12} md={8}>
          <Card variant="borderless">
            <Statistic title={translate('累计合同额')} value={totalContract} precision={0} prefix="RM" />
          </Card>
        </Col>
        <Col xs={12} md={8}>
          <Card variant="borderless">
            <Statistic title={translate('订单总数')} value={totalOrders} suffix={translate('单')} />
          </Card>
        </Col>
        <Col xs={12} md={8}>
          <Card variant="borderless">
            <Statistic
              title={translate('平均客单价')}
              value={totalOrders === 0 ? 0 : Math.round(totalContract / totalOrders)}
              prefix="RM"
            />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title={translate('合同额 vs 实收')} loading={isLoading}>
        <EChart option={monthlyOption} height={300} />
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={12}>
          <Card variant="borderless" title={translate('服务类目营收')} loading={isLoading}>
            <EChart option={categoryOption} height={280} />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card variant="borderless" title={translate('城市营收')}>
            <Table
              rowKey="city"
              size="small"
              loading={isLoading}
              pagination={false}
              dataSource={data?.byCity ?? []}
              columns={[
                { title: translate('城市'), dataIndex: 'city' },
                {
                  title: translate('合同额'),
                  dataIndex: 'amount',
                  align: 'right',
                  render: (value: number) => <Text strong>{formatCurrency(value)}</Text>,
                },
                {
                  title: translate('占全城'),
                  key: 'ratio',
                  align: 'right',
                  render: (_: unknown, record: { amount: number }) => {
                    const total = (data?.byCity ?? []).reduce((sum, row) => sum + row.amount, 0);
                    return total === 0 ? '-' : `${((record.amount / total) * 100).toFixed(1)}%`;
                  },
                },
              ]}
            />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title={translate('类目明细')}>
        <Table
          rowKey="category"
          size="small"
          loading={isLoading}
          pagination={false}
          dataSource={data?.byCategory ?? []}
          columns={[
            {
              title: translate('类目'),
              dataIndex: 'category',
              render: (value: ServiceCategory) => (
                <Tag bordered={false} color={SERVICE_CATEGORY[value]?.color}>
                  {SERVICE_CATEGORY[value]?.label ?? value}
                </Tag>
              ),
            },
            { title: translate('订单数'), dataIndex: 'orders', align: 'right' },
            {
              title: translate('合同额'),
              dataIndex: 'amount',
              align: 'right',
              render: (value: number) => formatCurrency(value),
            },
            {
              title: translate('客单价'),
              key: 'avg',
              align: 'right',
              render: (_: unknown, record: { amount: number; orders: number }) =>
                formatCurrency(record.orders === 0 ? 0 : record.amount / record.orders),
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
