import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Form, InputNumber, Spin, Switch } from 'antd';

import { request } from '@/api/request';
import PageContainer from '@/components/PageContainer';
import { translate } from '@/i18n';

interface DispatchRules {
  enabled: boolean;
  waitMinutes: number;
}

const key = ['auto-dispatch'];

export default function AutoDispatchPage(): JSX.Element {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const rules = useQuery({
    queryKey: key,
    queryFn: () => request<DispatchRules>({ url: '/auto-dispatch' }),
  });
  const save = useMutation({
    mutationFn: (data: DispatchRules) =>
      request<DispatchRules>({ url: '/auto-dispatch', method: 'PUT', data }),
    onSuccess: (updated) => {
      queryClient.setQueryData(key, updated);
      void message.success(translate('保存成功'));
    },
  });

  return (
    <PageContainer title={translate('自动派单规则')} parents={[translate('系统管理')]}>
      <Card>
        {rules.isPending ? <Spin /> : null}
        {rules.isError ? (
          <Button onClick={() => void rules.refetch()}>{translate('重试')}</Button>
        ) : null}
        {rules.data ? (
          <Form layout="vertical" initialValues={rules.data} onFinish={save.mutate}>
            <Form.Item name="enabled" label={translate('启用自动派单')} valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item
              name="waitMinutes"
              label={translate('无人接单等待时间（分钟）')}
              rules={[{ required: true, type: 'integer', min: 1, max: 1440 }]}
            >
              <InputNumber min={1} max={1440} precision={0} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={save.isPending}>
              {translate('保存')}
            </Button>
          </Form>
        ) : null}
      </Card>
    </PageContainer>
  );
}
