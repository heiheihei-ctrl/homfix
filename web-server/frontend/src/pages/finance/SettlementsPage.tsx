import { translate } from '@/i18n';
import { App, Button, Card, Popconfirm, Space, Table, Tag, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import PageContainer from '@/components/PageContainer';
import { useSettleTechnician, useSettlements, type Settlement } from '@/api/modules';
import { formatCurrency } from '@/utils/format';
import FinanceOverviewCards from './FinanceOverviewCards';

const { Text } = Typography;

function settlementLabel(status: Settlement['status']) {
  if (status === 'WITHDRAWING') return translate('提现审核中');
  return status === 'SETTLED' ? translate('已结算') : translate('待结算');
}

/** 导出 CSV（纯前端） */
function exportCsv(rows: Settlement[]): void {
  const header = ['ID', translate('师傅'), translate('完成订单'), translate('订单总额(RM)'), translate('平台管理费(RM)'), translate('应结算(RM)'), translate('状态')];
  const body = rows.map((row) => [
    row.technicianId,
    row.technicianName,
    row.orderCount,
    row.grossAmount.toFixed(2),
    row.commission.toFixed(2),
    row.payable.toFixed(2),
    settlementLabel(row.status),
  ]);
  const csv = [header, ...body].map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `settlements-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function SettlementsPage(): JSX.Element {
  const { message } = App.useApp();
  const { data = [], isLoading } = useSettlements();
  const settle = useSettleTechnician();

  const pending = data.filter((row) => row.status === 'PENDING');
  const pendingAmount = pending.reduce((sum, row) => sum + row.payable, 0);

  return (
    <PageContainer
      title={translate('结算单')}
      parents={[translate('财务中心')]}
      description={translate('仅统计已收齐款项的完工订单。应结算金额已扣除已付金额，提现审核中的订单暂不结算。')}
      extra={
        <Button
          icon={<DownloadOutlined />}
          disabled={data.length === 0}
          onClick={() => {
            exportCsv(data);
            message.success(translate('已导出结算单'));
          }}
        >
          {translate('导出 CSV')}
        </Button>
      }
    >
      <FinanceOverviewCards />

      <Card
        variant="borderless"
        title={
          <Space>
            {translate('师傅结算明细')}
            <Tag color="warning" bordered={false}>
              {translate('待结算')} {pending.length} {translate('人 ·')} {formatCurrency(pendingAmount, 2)}
            </Tag>
          </Space>
        }
      >
        <Table<Settlement>
          rowKey="technicianId"
          size="middle"
          loading={isLoading}
          dataSource={data}
          pagination={{ pageSize: 10, showTotal: (total) => translate('共 {0} 位师傅', [total]) }}
          columns={[
            { title: translate('师傅'), dataIndex: 'technicianName',
              render: (name: string, record) => `#${record.technicianId} ${name}` },
            { title: translate('完成订单'), dataIndex: 'orderCount', align: 'right', sorter: (a, b) => a.orderCount - b.orderCount },
            {
              title: translate('订单总额'),
              dataIndex: 'grossAmount',
              align: 'right',
              sorter: (a, b) => a.grossAmount - b.grossAmount,
              render: (value: number) => formatCurrency(value, 2),
            },
            {
              title: translate('平台管理费'),
              dataIndex: 'commission',
              align: 'right',
              render: (value: number) => <Text type="secondary">-{formatCurrency(value, 2)}</Text>,
            },
            {
              title: translate('应结算'),
              dataIndex: 'payable',
              align: 'right',
              render: (value: number) => <Text strong>{formatCurrency(value, 2)}</Text>,
            },
            {
              title: translate('状态'),
              dataIndex: 'status',
              filters: [
                { text: translate('已结算'), value: 'SETTLED' },
                { text: translate('待结算'), value: 'PENDING' },
                { text: translate('提现审核中'), value: 'WITHDRAWING' },
              ],
              onFilter: (value, record) => record.status === value,
              render: (value: Settlement['status']) =>
                <Tag color={value === 'SETTLED' ? 'success' : value === 'WITHDRAWING' ? 'processing' : 'warning'}>
                  {settlementLabel(value)}
                </Tag>,
            },
            {
              title: translate('操作'),
              key: 'action',
              width: 130,
              render: (_: unknown, record) =>
                record.status === 'PENDING' ? (
                  <Popconfirm
                    title={translate('确认将以下金额标记为已结算？')}
                    description={`#${record.technicianId} ${record.technicianName} · ${formatCurrency(record.payable, 2)}`}
                    okText={translate('确认')}
                    cancelText={translate('取消')}
                    onConfirm={() =>
                      settle.mutateAsync(record).then(() => message.success(translate('已结算')))
                    }
                  >
                    <Button type="link" size="small" loading={settle.isPending}>
                      {translate('标记已结算')}
                    </Button>
                  </Popconfirm>
                ) : (
                  <Text type="secondary">-</Text>
                ),
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
