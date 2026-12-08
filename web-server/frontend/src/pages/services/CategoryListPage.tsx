import { translate } from '@/i18n';
import { useMemo } from 'react';
import { Card, Col, Row, Statistic, Table, Tag, Typography } from 'antd';
import type { EChartsOption } from 'echarts';
import PageContainer from '@/components/PageContainer';
import EChart from '@/components/EChart';
import { useServiceCategories, type ServiceCategorySummary } from '@/api/modules';
import { categoryLabel, categoryTagColor } from '@/utils/category';

const { Text } = Typography;

export default function CategoryListPage(): JSX.Element {
  const categoriesQuery = useServiceCategories();
  const data = categoriesQuery.data ?? [];

  const totals = data.reduce(
    (acc, item) => ({
      items: acc.items + item.itemCount,
      orders: acc.orders + item.orderCount,
    }),
    { items: 0, orders: 0 },
  );

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0, data: [translate('服务项'), translate('累计订单')] },
      grid: { left: 40, right: 20, top: 40, bottom: 30, containLabel: true },
      xAxis: {
        type: 'category',
        data: data.map((item) => categoryLabel(item.name, item.categoryId)),
      },
      yAxis: { type: 'value' },
      series: [
        {
          name: translate('服务项'),
          type: 'bar',
          data: data.map((item) => item.itemCount),
          itemStyle: { color: '#1677ff', borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 26,
        },
        {
          name: translate('累计订单'),
          type: 'bar',
          data: data.map((item) => item.orderCount),
          itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 26,
        },
      ],
    }),
    [data],
  );

  return (
    <PageContainer
      title={translate('分类统计')}
      description={translate('按「分类管理」中的分类汇总服务项、价格区间与成交情况')}
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('服务分类')} value={data.length} suffix={translate('类')} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('服务项目')} value={totals.items} suffix={translate('项')} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card variant="borderless">
            <Statistic title={translate('分类累计订单')} value={totals.orders} suffix={translate('单')} />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title={translate('分类分布')} loading={categoriesQuery.isLoading}>
        <EChart option={option} height={300} />
      </Card>

      <Card variant="borderless" title={translate('分类明细')}>
        <Table<ServiceCategorySummary>
          rowKey="categoryId"
          size="middle"
          loading={categoriesQuery.isLoading}
          dataSource={data}
          pagination={false}
          columns={[
            {
              title: translate('分类名称'),
              dataIndex: 'categoryId',
              render: (_: unknown, record) => (
                <Tag bordered={false} color={categoryTagColor(record.categoryId)}>
                  {categoryLabel(record.name, record.categoryId)}
                </Tag>
              ),
            },
            { title: translate('服务项'), dataIndex: 'itemCount', align: 'right' },
            { title: translate('已上架'), dataIndex: 'enabledCount', align: 'right' },
            {
              title: translate('价格区间（RM）'),
              key: 'price',
              align: 'right',
              render: (_, record) => (
                <Text>
                  {record.minPrice.toFixed(0)} – {record.maxPrice.toFixed(0)}
                </Text>
              ),
            },
            { title: translate('累计订单'), dataIndex: 'orderCount', align: 'right' },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
