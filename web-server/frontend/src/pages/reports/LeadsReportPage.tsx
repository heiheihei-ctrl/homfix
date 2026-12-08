import { translate } from '@/i18n';
import { useMemo } from 'react';
import { Card, Col, Progress, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import type { EChartsOption } from 'echarts';
import PageContainer from '@/components/PageContainer';
import EChart from '@/components/EChart';
import { useLeadsReport } from '@/api/modules';
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL } from '@/constants/enums';

const { Text } = Typography;

export default function LeadsReportPage(): JSX.Element {
  const { data, isLoading } = useLeadsReport();

  const trendOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { left: 10, right: 20, top: 30, bottom: 10, containLabel: true },
      xAxis: {
        type: 'category',
        data: (data?.trend ?? []).map((row) => row.date.slice(5)),
        axisLabel: { fontSize: 10, interval: 2 },
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: translate('新增线索'),
          type: 'line',
          smooth: true,
          showSymbol: false,
          areaStyle: { opacity: 0.18 },
          data: (data?.trend ?? []).map((row) => row.count),
          itemStyle: { color: '#1677ff' },
        },
      ],
    }),
    [data],
  );

  const sourceOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'item', formatter: translate('{b}: {c} 条 ({d}%)') },
      legend: { bottom: 0, icon: 'circle' },
      series: [
        {
          type: 'pie',
          radius: ['45%', '68%'],
          center: ['50%', '45%'],
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { formatter: '{b}\n{d}%', fontSize: 11 },
          data: (data?.bySource ?? []).map((row) => ({
            name: LEAD_SOURCE_LABEL[row.source] ?? row.source,
            value: row.count,
          })),
        },
      ],
    }),
    [data],
  );

  const cityOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 10, right: 30, top: 20, bottom: 10, containLabel: true },
      xAxis: { type: 'value' },
      yAxis: {
        type: 'category',
        data: [...(data?.byCity ?? [])].reverse().map((row) => row.city),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: [...(data?.byCity ?? [])].reverse().map((row) => row.count),
          itemStyle: { color: '#1677ff', borderRadius: [0, 4, 4, 0] },
          barMaxWidth: 18,
          label: { show: true, position: 'right', fontSize: 11 },
        },
      ],
    }),
    [data],
  );

  const funnelTotal = data?.funnel[0]?.count ?? 0;

  return (
    <PageContainer title={translate('线索分析')} parents={[translate('数据报表')]} description={translate('线索来源、区域分布与转化漏斗（近 30 天趋势）')}>
      <Row gutter={[16, 16]}>
        <Col xs={12} md={8}>
          <Card variant="borderless">
            <Statistic title={translate('累计线索')} value={data?.total ?? 0} suffix={translate('条')} />
          </Card>
        </Col>
        <Col xs={12} md={8}>
          <Card variant="borderless">
            <Statistic
              title={translate('整体转化率')}
              value={((data?.conversionRate ?? 0) * 100).toFixed(1)}
              suffix="%"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={8}>
          <Card variant="borderless">
            <Statistic
              title={translate('近 30 天新增')}
              value={(data?.trend ?? []).reduce((sum, row) => sum + row.count, 0)}
              suffix={translate('条')}
            />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title={translate('近 30 天新增线索')} loading={isLoading}>
        <EChart option={trendOption} height={260} />
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={10}>
          <Card variant="borderless" title={translate('线索来源')} loading={isLoading}>
            <EChart option={sourceOption} height={300} />
          </Card>
        </Col>
        <Col xs={24} xl={14}>
          <Card variant="borderless" title={translate('城市分布')} loading={isLoading}>
            <EChart option={cityOption} height={300} />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title={translate('转化漏斗')}>
        <Table
          rowKey="stage"
          size="small"
          pagination={false}
          loading={isLoading}
          dataSource={data?.funnel ?? []}
          columns={[
            {
              title: translate('阶段'),
              dataIndex: 'stage',
              render: (value: string) => (
                <Tag bordered={false} color={value === 'WON' ? 'success' : 'blue'}>
                  {LEAD_STAGE_LABEL[value] ?? value}
                </Tag>
              ),
            },
            {
              title: translate('线索数'),
              dataIndex: 'count',
              align: 'right',
              render: (value: number) => <Text strong>{value}</Text>,
            },
            {
              title: translate('漏斗占比'),
              key: 'ratio',
              width: 360,
              render: (_: unknown, record: { count: number }) => (
                <Space>
                  <Progress
                    percent={funnelTotal === 0 ? 0 : Math.round((record.count / funnelTotal) * 100)}
                    size="small"
                    style={{ width: 240 }}
                    showInfo={false}
                  />
                  <Text type="secondary">
                    {funnelTotal === 0 ? 0 : ((record.count / funnelTotal) * 100).toFixed(1)}%
                  </Text>
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
