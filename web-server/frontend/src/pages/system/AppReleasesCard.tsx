import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Form, Input, Select, Table } from 'antd';
import dayjs from 'dayjs';

import { request } from '@/api/request';

interface ReleaseForm {
  app: 'user' | 'worker';
  platform: 'android' | 'ios';
  version: string;
  url: string;
  notes: string;
}

interface Release extends ReleaseForm {
  publishedAt: string;
}

const releaseKey = ['app-releases'];
const appLabels = { user: '用户端', worker: '师傅端' };
const platformLabels = { android: 'Android', ios: 'iOS' };

export default function AppReleasesCard(): JSX.Element {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<ReleaseForm>();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: releaseKey,
    queryFn: () => request<Release[]>({ url: '/app-releases' }),
  });
  const publish = useMutation({
    mutationFn: ({ app, platform, ...release }: ReleaseForm) =>
      request<Release>({ method: 'POST', url: `/app-releases/${app}/${platform}`, data: release }),
    onSuccess: () => {
      form.resetFields(['version', 'url', 'notes']);
      message.success('新版本已发布');
      return queryClient.invalidateQueries({ queryKey: releaseKey });
    },
  });

  function confirmRelease(release: ReleaseForm): void {
    modal.confirm({
      title: `发布${appLabels[release.app]} ${platformLabels[release.platform]} ${release.version}？`,
      content: '使用较旧版本的用户，下次打开 App 时将看到更新提示。',
      okText: '确认发布',
      cancelText: '取消',
      onOk: () => publish.mutateAsync(release),
    });
  }

  return (
    <Card variant="borderless" title="App 版本发布">
      <Form
        form={form}
        layout="vertical"
        initialValues={{ app: 'user', platform: 'android' }}
        onFinish={confirmRelease}
        style={{ maxWidth: 640 }}
      >
        <Form.Item name="app" label="应用" rules={[{ required: true }]}>
          <Select options={[{ value: 'user', label: '用户端' }, { value: 'worker', label: '师傅端' }]} />
        </Form.Item>
        <Form.Item name="platform" label="平台" rules={[{ required: true }]}>
          <Select options={[{ value: 'android', label: 'Android' }, { value: 'ios', label: 'iOS' }]} />
        </Form.Item>
        <Form.Item name="version" label="版本号" rules={[{ required: true, pattern: /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/, message: '请输入类似 1.2.3 的版本号' }]}>
          <Input placeholder="1.2.3" />
        </Form.Item>
        <Form.Item name="url" label="更新链接" extra="Android 填写 HTTPS APK 下载或商店链接，iOS 填写 App Store 应用链接。" rules={[{ required: true, type: 'url' }]}>
          <Input maxLength={2048} placeholder="https://" />
        </Form.Item>
        <Form.Item name="notes" label="更新说明" rules={[{ required: true, whitespace: true }]}>
          <Input.TextArea rows={3} maxLength={1000} showCount />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={publish.isPending}>发布版本</Button>
      </Form>
      <Table<Release>
        style={{ marginTop: 24 }}
        rowKey={({ app, platform, version }) => `${app}-${platform}-${version}`}
        dataSource={data}
        loading={isLoading}
        scroll={{ x: 640 }}
        columns={[
          { title: '应用', dataIndex: 'app', render: (_, row) => appLabels[row.app] },
          { title: '平台', dataIndex: 'platform', render: (_, row) => platformLabels[row.platform] },
          { title: '版本', dataIndex: 'version' },
          { title: '更新说明', dataIndex: 'notes', ellipsis: true },
          { title: '发布时间', dataIndex: 'publishedAt', render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm') },
        ]}
      />
    </Card>
  );
}
