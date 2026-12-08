import { translate } from '@/i18n';
import { useState } from 'react';
import { Card, DatePicker, Input, Select, Space, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import PageContainer from '@/components/PageContainer';
import { usePayments, type Payment, type PaymentQuery } from '@/api/modules';
import {
  PAYMENT_METHOD,
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_STATUS,
  PAYMENT_STATUS_OPTIONS,
  type PaymentMethod,
  type PaymentStatus,
} from '@/constants/enums';
import { formatCurrency } from '@/utils/format';
import FinanceOverviewCards from './FinanceOverviewCards';

const { Text } = Typography;
const { RangePicker } = DatePicker;

export default function ReceiptsPage(): JSX.Element {
  const [query, setQuery] = useState<PaymentQuery>({ page: 1, pageSize: 10 });
  const paymentsQuery = usePayments(query);

  const patch = (value: Partial<PaymentQuery>): void => setQuery((prev) => ({ ...prev, ...value, page: 1 }));

  const columns: TableColumnsType<Payment> = [
    { title: translate('流水号'), dataIndex: 'receiptNo', width: 170, render: (value: string) => <Text copyable>{value}</Text> },
    { title: translate('关联订单'), dataIndex: 'orderNo', width: 150 },
    { title: translate('付款人'), dataIndex: 'customerName', width: 170 },
    {
      title: translate('金额'),
      dataIndex: 'amount',
      width: 130,
      align: 'right',
      render: (value: number, record) => (
        <Text strong type={record.status === 'REFUNDED' ? 'danger' : undefined}>
          {record.status === 'REFUNDED' ? '-' : ''}
          {formatCurrency(value, 2)}
        </Text>
      ),
    },
    {
      title: translate('支付方式'),
      dataIndex: 'method',
      width: 120,
      render: (value: PaymentMethod) => (
        <Tag bordered={false} color={PAYMENT_METHOD[value].color}>
          {PAYMENT_METHOD[value].label}
        </Tag>
      ),
    },
    {
      title: translate('状态'),
      dataIndex: 'status',
      width: 100,
      render: (value: PaymentStatus) => <Tag color={PAYMENT_STATUS[value].color}>{PAYMENT_STATUS[value].label}</Tag>,
    },
    {
      title: translate('到账时间'),
      dataIndex: 'paidAt',
      width: 170,
      render: (value: string, record) => (record.status === 'PENDING' ? '—' : dayjs(value).format('YYYY-MM-DD HH:mm')),
    },
  ];

  return (
    <PageContainer title={translate('收款流水')} parents={[translate('财务中心')]} description={translate('客户付款记录，支持按日期、支付方式与状态筛选')}>
      <FinanceOverviewCards />

      <Card variant="borderless">
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder={translate('流水号 / 订单号 / 付款人')}
            prefix={<SearchOutlined />}
            style={{ width: 260 }}
            onSearch={(keyword) => patch({ keyword })}
          />
          <RangePicker
            onChange={(range: null | (Dayjs | null)[]) =>
              patch({
                startDate: range?.[0]?.format('YYYY-MM-DD'),
                endDate: range?.[1]?.format('YYYY-MM-DD'),
              })
            }
            presets={[
              { label: translate('今天'), value: [dayjs().startOf('day'), dayjs().endOf('day')] },
              { label: translate('近 7 天'), value: [dayjs().subtract(6, 'day'), dayjs()] },
              { label: translate('本月'), value: [dayjs().startOf('month'), dayjs()] },
            ]}
          />
          <Select
            allowClear
            placeholder={translate('支付方式')}
            style={{ width: 140 }}
            options={PAYMENT_METHOD_OPTIONS}
            onChange={(method?: PaymentMethod) => patch({ method })}
          />
          <Select
            allowClear
            placeholder={translate('状态')}
            style={{ width: 120 }}
            options={PAYMENT_STATUS_OPTIONS}
            onChange={(status?: PaymentStatus) => patch({ status })}
          />
        </Space>

        <Table<Payment>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={paymentsQuery.data?.list}
          loading={paymentsQuery.isFetching}
          scroll={{ x: 1000 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: paymentsQuery.data?.total ?? 0,
            showSizeChanger: true,
            showTotal: (total) => (
              <span>
                {translate('共')} {total} {translate('笔，合计')}{' '}
                <Text strong>{formatCurrency(paymentsQuery.data?.totalAmount ?? 0, 2)}</Text>
              </span>
            ),
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
        />
      </Card>
    </PageContainer>
  );
}
