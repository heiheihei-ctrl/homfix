import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Space, Spin, Tag } from 'antd';

import type { PageResult, ServiceItem } from '@/api/modules';
import { request } from '@/api/request';
import { translate } from '@/i18n';

import ManagementTablePage, { type ManagementColumn } from './ManagementTablePage';
import { warrantyConfig } from './management-config';

const PAGE_SIZE = 100;

async function loadServices(signal: AbortSignal): Promise<ServiceItem[]> {
  const list: ServiceItem[] = [];
  for (let page = 1; ; page += 1) {
    const result = await request<PageResult<ServiceItem>>({
      url: '/services',
      params: { page, pageSize: PAGE_SIZE },
      signal,
    });
    list.push(...result.list);
    if (list.length >= result.total || result.list.length === 0) return list;
  }
}

export default function WarrantyRulesPage(): JSX.Element {
  const services = useQuery({
    queryKey: ['services', 'warranty-options'],
    queryFn: ({ signal }) => loadServices(signal),
  });
  if (services.isPending) return <Spin />;
  if (!services.data) {
    return (
      <Alert
        type="error"
        message={translate('操作失败，请稍后重试')}
        action={<Button onClick={() => void services.refetch()}>{translate('重试')}</Button>}
      />
    );
  }

  const options = services.data.map(({ id, name, code }) => ({
    label: `${name} (${code})`,
    value: String(id),
  }));
  const names = new Map(services.data.map(({ id, name }) => [String(id), name]));
  const fields = warrantyConfig.fields.map((field) =>
    field.key === 'serviceIds' ? { ...field, options } : field,
  );
  const columns = warrantyConfig.columns.map<ManagementColumn>((column) =>
    column.key === 'serviceIds'
      ? {
          ...column,
          render: (value, record) =>
            Array.isArray(value) && value.length ? (
              <Space size={[0, 4]} wrap>
                {value.map(String).map((id) => (
                  <Tag key={id}>{names.get(id) ?? id}</Tag>
                ))}
              </Space>
            ) : (
              String(record.category || translate('默认'))
            ),
        }
      : column,
  );

  return <ManagementTablePage {...warrantyConfig} fields={fields} columns={columns} />;
}
