import type { ReactNode } from 'react';
import { Card, Skeleton, Statistic, Tag, Tooltip } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, InfoCircleOutlined } from '@ant-design/icons';

interface Props {
  title: string;
  tip?: string;
  value: number;
  prefix?: string;
  suffix?: string;
  /** 环比增长率（%） */
  growth?: number;
  icon: ReactNode;
  accent: string;
  footer?: string;
  precision?: number;
  loading?: boolean;
}

/** 工作台顶部指标卡片 */
export default function StatCard({
  title,
  tip,
  value,
  prefix,
  suffix,
  growth,
  icon,
  accent,
  footer,
  precision = 0,
  loading = false,
}: Props): JSX.Element {
  const up = (growth ?? 0) >= 0;

  return (
    <Card
      variant="borderless"
      style={{ height: '100%' }}
      styles={{ body: { padding: 20 } }}
      loading={false}
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#8c8c8c', fontSize: 14 }}>
              {title}
              {tip && (
                <Tooltip title={tip}>
                  <InfoCircleOutlined style={{ marginLeft: 6, fontSize: 12 }} />
                </Tooltip>
              )}
            </span>
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${accent}1a`,
                color: accent,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
              }}
            >
              {icon}
            </span>
          </div>

          <Statistic
            value={value}
            precision={precision}
            prefix={prefix}
            suffix={suffix}
            valueStyle={{ fontSize: 28, fontWeight: 600, marginTop: 6 }}
          />

          <div style={{ marginTop: 8, minHeight: 22 }}>
            {typeof growth === 'number' && (
              <Tag
                color={up ? 'success' : 'error'}
                bordered={false}
                icon={up ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                style={{ marginInlineEnd: 8 }}
              >
                {up ? '+' : ''}
                {growth}%
              </Tag>
            )}
            <span style={{ color: '#bfbfbf', fontSize: 12 }}>{footer}</span>
          </div>
        </>
      )}
    </Card>
  );
}
