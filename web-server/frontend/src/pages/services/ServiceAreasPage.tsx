import { translate } from '@/i18n';
import { useMemo } from 'react';
import { Card, Col, Row, Statistic, Table, Typography } from 'antd';
import type { EChartsOption } from 'echarts';
import PageContainer from '@/components/PageContainer';
import EChart from '@/components/EChart';
import { useServiceAreas, type ServiceArea } from '@/api/modules';

const { Text } = Typography;

export default function ServiceAreasPage(): JSX.Element {
  const areasQuery = useServiceAreas();
  const data = areasQuery.data ?? [];

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0, data: [translate('订单数'), translate('师傅数'), translate('服务项目')] },
      grid: { left: 40, right: 20, top: 40, bottom: 30, containLabel: true },
      xAxis: { type: 'category', data: data.map((item) => item.city), axisLabel: { interval: 0, fontSize: 11 } },
      yAxis: { type: 'value' },
      series: [
        { name: translate('订单数'), type: 'bar', data: data.map((item) => item.orderCount), itemStyle: { color: '#1677ff', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 26 },
        { name: translate('师傅数'), type: 'bar', data: data.map((item) => item.technicianCount), itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 26 },
        { name: translate('服务项目'), type: 'bar', data: data.map((item) => item.serviceCount), itemStyle: { color: '#fa8c16', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 26 },
      ],
    }),
    [data],
  );

  const totals = data.reduce(
    (acc, item) => ({
      orders: acc.orders + item.orderCount,
      technicians: acc.technicians + item.technicianCount,
    }),
    { orders: 0, technicians: 0 },
  );

  return (
    <PageContainer title={translate('服务区域')} parents={[translate('服务管理')]} description={translate('各城市服务覆盖、师傅供给与订单需求对比')}>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('覆盖城市')} value={data.length} suffix={translate('个')} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('累计订单')} value={totals.orders} suffix={translate('单')} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic
              title={translate('平均每位师傅承接')}
              value={totals.technicians === 0 ? 0 : totals.orders / totals.technicians}
              precision={1}
              suffix={translate('单')}
            />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title={translate('城市供需对比')} loading={areasQuery.isLoading}>
        <EChart option={option} height={340} />
      </Card>

      <Card variant="borderless" title={translate('区域明细')}>
        <Table<ServiceArea>
          rowKey="city"
          size="middle"
          loading={areasQuery.isLoading}
          dataSource={data}
          pagination={false}
          columns={[
            { title: translate('城市'), dataIndex: 'city' },
            { title: translate('在售服务'), dataIndex: 'serviceCount', align: 'right' },
            { title: translate('师傅数'), dataIndex: 'technicianCount', align: 'right' },
            { title: translate('订单数'), dataIndex: 'orderCount', align: 'right' },
            {
              title: translate('供需比（单/人）'),
              key: 'ratio',
              align: 'right',
              render: (_, record) => {
                const ratio = record.technicianCount === 0 ? Infinity : record.orderCount / record.technicianCount;
                const tight = ratio > 6;
                return (
                  <Text type={tight ? 'danger' : undefined} strong={tight}>
                    {Number.isFinite(ratio) ? ratio.toFixed(1) : translate('无师傅')}
                    {tight ? translate('（运力紧张）') : ''}
                  </Text>
                );
              },
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
