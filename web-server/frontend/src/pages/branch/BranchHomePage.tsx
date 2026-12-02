import { Card, Col, Descriptions, Row, Statistic, Table, Tag, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import PageContainer from '@/components/PageContainer';
import { useBusinessCenterOverview } from '@/api/modules';
import { BUSINESS_CENTER_STATUS, ORDER_STATUS } from '@/constants/enums';

const { Text } = Typography;

export default function BranchHomePage(): JSX.Element {
  const navigate = useNavigate();
  const overviewQuery = useBusinessCenterOverview();
  const data = overviewQuery.data;

  const center = data?.center;
  const stats = data?.stats;

  return (
    <PageContainer
      title={center ? `${center.name} · 首页` : '业务中心首页'}
      description={
        center
          ? `${center.serviceArea} ｜ 平台管理费比例 ${center.feeRate}%`
          : '本中心经营数据概览'
      }
      extra={
        center && (
          <Tag color={BUSINESS_CENTER_STATUS[center.status].color}>
            {BUSINESS_CENTER_STATUS[center.status].label}
          </Tag>
        )
      }
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless">
            <Statistic title="今日新增订单" value={stats?.todayOrders ?? 0} suffix="单" />
            <Text type="secondary" style={{ fontSize: 12 }}>
              待派单 {stats?.pendingOrders ?? 0} 单
            </Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless">
            <Statistic title="服务中订单" value={stats?.processingOrders ?? 0} suffix="单" />
            <Text type="secondary" style={{ fontSize: 12 }}>
              已完成 {stats?.completedOrders ?? 0} 单
            </Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless">
            <Statistic title="今日实收" value={stats?.todayReceived ?? 0} precision={2} prefix="RM" />
            <Text type="secondary" style={{ fontSize: 12 }}>
              累计合同额 RM {(stats?.contractAmount ?? 0).toLocaleString('en-MY')}
            </Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless">
            <Statistic title="在册师傅" value={stats?.technicians ?? 0} suffix="人" />
            <Text type="secondary" style={{ fontSize: 12 }}>
              累计线索 {stats?.leads ?? 0} 条
            </Text>
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" title="中心信息" loading={overviewQuery.isLoading}>
        {center && (
          <Descriptions
            column={{ xs: 1, sm: 2, lg: 3 }}
            items={[
              { key: 'name', label: '中心名称', children: center.name },
              { key: 'manager', label: '负责人', children: center.manager },
              { key: 'city', label: '覆盖城市', children: center.city },
              { key: 'area', label: '服务区域', children: center.serviceArea },
              { key: 'fee', label: '平台管理费', children: `${center.feeRate}%` },
              { key: 'code', label: '中心编号', children: center.code },
            ]}
          />
        )}
      </Card>

      <Card
        variant="borderless"
        title="最新订单"
        extra={<a onClick={() => navigate('/branch/orders')}>查看全部</a>}
      >
        <Table
          rowKey="id"
          size="middle"
          loading={overviewQuery.isLoading}
          dataSource={data?.recentOrders ?? []}
          pagination={false}
          columns={[
            { title: '订单号', dataIndex: 'orderNo', width: 170 },
            { title: '客户', dataIndex: 'customerName', width: 120 },
            { title: '服务项目', dataIndex: 'serviceName', width: 200 },
            {
              title: '金额',
              dataIndex: 'amount',
              width: 120,
              align: 'right',
              render: (value: number) => `RM ${value.toFixed(2)}`,
            },
            {
              title: '状态',
              dataIndex: 'status',
              width: 110,
              render: (value: keyof typeof ORDER_STATUS) => (
                <Tag color={ORDER_STATUS[value].color}>{ORDER_STATUS[value].label}</Tag>
              ),
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
