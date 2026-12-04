import type { ReactNode } from 'react';
import { Breadcrumb, Space, Typography } from 'antd';

const { Title, Text } = Typography;

interface Props {
  title?: string;
  parents?: string[];
  description?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}

/** 业务页面统一外壳：面包屑 + 标题 + 操作区 + 内容 */
export default function PageContainer({
  title,
  parents = [],
  description,
  extra,
  children,
}: Props): JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {title || extra ? <div>
        {title && parents.length > 0 && (
          <Breadcrumb
            items={[...parents.map((label) => ({ title: label })), { title }]}
            style={{ fontSize: 12, marginBottom: 6 }}
          />
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          {title ? <Space direction="vertical" size={2}>
            <Title level={4} style={{ margin: 0 }}>
              {title}
            </Title>
            {description && <Text type="secondary">{description}</Text>}
          </Space> : <span />}
          {extra}
        </div>
      </div> : null}
      {children}
    </div>
  );
}
