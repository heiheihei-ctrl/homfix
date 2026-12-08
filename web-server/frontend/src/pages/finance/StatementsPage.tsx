import { translate } from '@/i18n';
import { useMemo } from 'react';
import { Card, Progress, Table, Typography } from 'antd';
import type { EChartsOption } from 'echarts';
import PageContainer from '@/components/PageContainer';
import EChart from '@/components/EChart';
import { useStatements, type Statement } from '@/api/modules';
import { formatCurrency } from '@/utils/format';

const { Text } = Typography;

export default function StatementsPage(): JSX.Element {
  const { data = [], isLoading } = useStatements();

  const option = useMemo<EChartsOption>(() => {
    const rows = [...data].reverse();
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0 },
      grid: { left: 20, right: 50, top: 40, bottom: 10, containLabel: true },
      xAxis: { type: 'category', data: rows.map((row) => row.month) },
      yAxis: [
        { type: 'value', name: 'RM', axisLabel: { formatter: (v: number) => `${v / 1000}K` } },
        { type: 'value', name: translate('回款率'), max: 100, axisLabel: { formatter: '{value}%' } },
      ],
      series: [
        { name: translate('合同额'), type: 'bar', data: rows.map((row) => Math.round(row.contractAmount)), itemStyle: { color: '#91caff', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 32 },
        { name: translate('实收'), type: 'bar', data: rows.map((row) => Math.round(row.receivedAmount)), itemStyle: { color: '#1677ff', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 32 },
        { name: translate('回款率'), type: 'line', yAxisIndex: 1, smooth: true, data: rows.map((row) => Math.round(row.collectionRate * 100)), itemStyle: { color: '#fa8c16' } },
      ],
    };
  }, [data]);

  return (
    <PageContainer title={translate('对账单')} parents={[translate('财务中心')]} description={translate('按月汇总合同额、实收与退款，核对回款情况')}>
      <Card variant="borderless" title={translate('月度回款趋势')} loading={isLoading}>
        <EChart option={option} height={320} />
      </Card>

      <Card variant="borderless" title={translate('月度对账明细')}>
        <Table<Statement>
          rowKey="month"
          size="middle"
          loading={isLoading}
          dataSource={data}
          pagination={false}
          columns={[
            { title: translate('月份'), dataIndex: 'month', render: (value: string) => <Text strong>{value}</Text> },
            { title: translate('订单数'), dataIndex: 'orderCount', align: 'right' },
            { title: translate('合同额'), dataIndex: 'contractAmount', align: 'right', render: (v: number) => formatCurrency(v, 2) },
            { title: translate('实收'), dataIndex: 'receivedAmount', align: 'right', render: (v: number) => <Text strong>{formatCurrency(v, 2)}</Text> },
            {
              title: translate('退款'),
              dataIndex: 'refundedAmount',
              align: 'right',
              render: (v: number) => (v > 0 ? <Text type="danger">-{formatCurrency(v, 2)}</Text> : '-'),
            },
            {
              title: translate('回款率'),
              dataIndex: 'collectionRate',
              width: 200,
              render: (v: number) => <Progress percent={Math.round(v * 100)} size="small" />,
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
