import { translate } from '@/i18n';
import { Card, Col, Row, Statistic, Skeleton } from 'antd';
import {
  AccountBookOutlined,
  BankOutlined,
  DollarOutlined,
  RollbackOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { useFinanceOverview } from '@/api/modules';

/** 财务中心顶部概览（多个财务页面复用） */
export default function FinanceOverviewCards(): JSX.Element {
  const { data, isLoading } = useFinanceOverview();

  const items = [
    { title: translate('今日实收'), value: data?.todayReceived, icon: <DollarOutlined />, color: '#fa8c16' },
    { title: translate('本月实收'), value: data?.monthReceived, icon: <WalletOutlined />, color: '#1677ff' },
    { title: translate('应收未收'), value: data?.receivable, icon: <AccountBookOutlined />, color: '#722ed1' },
    { title: translate('平台佣金(本月)'), value: data?.platformIncome, icon: <BankOutlined />, color: '#52c41a' },
    { title: translate('累计退款'), value: data?.refunded, icon: <RollbackOutlined />, color: '#ff4d4f' },
  ];

  return (
    <Row gutter={[16, 16]}>
      {items.map((item) => (
        <Col xs={12} sm={8} xl={4} flex="1 1 190px" key={item.title}>
          <Card variant="borderless" styles={{ body: { padding: 16 } }}>
            {isLoading ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title={
                  <span>
                    <span style={{ color: item.color, marginRight: 6 }}>{item.icon}</span>
                    {item.title}
                  </span>
                }
                value={item.value ?? 0}
                precision={2}
                prefix="RM"
                valueStyle={{ fontSize: 20, fontWeight: 600 }}
              />
            )}
          </Card>
        </Col>
      ))}
    </Row>
  );
}
