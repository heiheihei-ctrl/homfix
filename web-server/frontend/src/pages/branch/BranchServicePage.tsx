import { useState } from 'react';
import { Card, Select, Space, Table, Tag } from 'antd';
import PageContainer from '@/components/PageContainer';
import { useAppCategories, useServices, type ServiceItem } from '@/api/modules';
import { SERVICE_CATEGORY } from '@/constants/enums';
import { categoryLabel, categoryTagColor } from '@/utils/category';
import { useAuthStore } from '@/stores/auth';

export default function BranchServicePage(): JSX.Element {
  const city = useAuthStore((state) => state.user?.city);
  const [categoryId, setCategoryId] = useState<string>();

  const servicesQuery = useServices({ page: 1, pageSize: 50, categoryId });
  const categoriesQuery = useAppCategories();
  const data = servicesQuery.data?.list ?? [];
  const categories = categoriesQuery.data?.items ?? [];

  const renderCategory = (record: ServiceItem): JSX.Element => {
    const managed = categories.find((item) => item.id === record.categoryId);
    if (managed) {
      return (
        <Tag bordered={false} color={categoryTagColor(managed.id)}>
          {categoryLabel(managed.name, managed.id)}
        </Tag>
      );
    }
    const legacy = SERVICE_CATEGORY[record.category];
    return <Tag bordered={false}>{legacy?.label ?? '未分类'}</Tag>;
  };

  return (
    <PageContainer
      title="服务管理"
      description={`本中心（${city ?? '当前城市'}）已开通的服务项目与标准价`}
      extra={
        <Space>
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="全部分类"
            style={{ width: 180 }}
            value={categoryId}
            onChange={(value?: string) => setCategoryId(value)}
            options={categories.map((item) => ({
              value: item.id,
              label: categoryLabel(item.name, item.id),
            }))}
          />
        </Space>
      }
    >
      <Card variant="borderless">
        <Table<ServiceItem>
          rowKey="id"
          loading={servicesQuery.isLoading}
          dataSource={data}
          pagination={false}
          columns={[
            { title: '服务编码', dataIndex: 'code', width: 150 },
            { title: '服务名称', dataIndex: 'name', width: 220 },
            {
              title: '分类',
              dataIndex: 'categoryId',
              width: 130,
              render: (_: unknown, record) => renderCategory(record),
            },
            {
              title: '标准价',
              dataIndex: 'basePrice',
              width: 130,
              align: 'right',
              render: (value: number) => `RM ${value.toFixed(2)}`,
            },
            { title: '预计工时', dataIndex: 'durationMin', width: 110, align: 'right', render: (value: number) => `${value} 分钟` },
            {
              title: '状态',
              dataIndex: 'enabled',
              width: 100,
              render: (value: boolean) =>
                value ? <Tag color="success">已上架</Tag> : <Tag>已下架</Tag>,
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}
