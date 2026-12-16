import { translate } from '@/i18n';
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
  sha256?: string;
}

interface Release extends ReleaseForm {
  publishedAt: string;
}

const releaseKey = ['app-releases'];
const appLabels = { user: translate('用户端'), worker: translate('师傅端') };
const platformLabels = { android: 'Android', ios: 'iOS' };

export default function AppReleasesCard(): JSX.Element {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<ReleaseForm>();
  const platform = Form.useWatch('platform', form) ?? 'android';
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: releaseKey,
    queryFn: () => request<Release[]>({ url: '/app-releases' }),
    select: (releases) => [...releases].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    ),
  });
  const publish = useMutation({
    mutationFn: ({ app, platform, ...release }: ReleaseForm) =>
      request<Release>({ method: 'POST', url: `/app-releases/${app}/${platform}`, data: release }),
    onSuccess: () => {
      form.resetFields(['version', 'url', 'notes', 'sha256']);
      message.success(translate('新版本已发布'));
      return queryClient.invalidateQueries({ queryKey: releaseKey });
    },
  });
  const remove = useMutation({
    mutationFn: ({ app, platform, version }: Release) =>
      request<void>({ method: 'DELETE', url: `/app-releases/${app}/${platform}/${version}` }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: releaseKey }),
  });

  function confirmDelete(release: Release): void {
    const label = `${appLabels[release.app]} ${platformLabels[release.platform]} ${release.version}`;
    modal.confirm({
      title: translate('删除 {0}？删除后不可恢复', [label]),
      okText: translate('删除'),
      okType: 'danger',
      cancelText: translate('取消'),
      onOk: () => remove.mutateAsync(release),
    });
  }

  function confirmRelease(release: ReleaseForm): void {
    modal.confirm({
      title: translate('发布{0} {1} {2}？', [appLabels[release.app], platformLabels[release.platform], release.version]),
      content: translate('使用较旧版本的用户，下次打开 App 时将看到更新提示。'),
      okText: translate('确认发布'),
      cancelText: translate('取消'),
      onOk: () => publish.mutateAsync(release),
    });
  }

  return (
    <Card variant="borderless" title={translate('App 版本发布')}>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ app: 'user', platform: 'android' }}
        onFinish={confirmRelease}
        style={{ maxWidth: 640 }}
      >
        <Form.Item name="app" label={translate('应用')} rules={[{ required: true }]}>
          <Select options={[{ value: 'user', label: translate('用户端') }, { value: 'worker', label: translate('师傅端') }]} />
        </Form.Item>
        <Form.Item name="platform" label={translate('平台')} rules={[{ required: true }]}>
          <Select options={[{ value: 'android', label: 'Android' }, { value: 'ios', label: 'iOS' }]} />
        </Form.Item>
        <Form.Item name="version" label={translate('版本号')} rules={[{ required: true, pattern: /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/, message: translate('请输入类似 1.2.3 的版本号') }]}>
          <Input placeholder="1.2.3" />
        </Form.Item>
        <Form.Item name="url" label={translate('更新链接')} extra={translate('Android 填写 HTTPS APK 下载直链，iOS 填写 App Store 应用链接。')} rules={[{ required: true, type: 'url' }]}>
          <Input maxLength={2048} placeholder="https://" />
        </Form.Item>
        {platform === 'android' && (
          <Form.Item
            name="sha256"
            label="APK SHA-256"
            preserve={false}
            normalize={(value: string) => value.trim()}
            rules={[{ required: true, pattern: /^[a-f0-9]{64}$/i, message: translate('请输入 APK 的 64 位 SHA-256 十六进制摘要') }]}
          >
            <Input autoComplete="off" />
          </Form.Item>
        )}
        <Form.Item name="notes" label={translate('更新说明')} rules={[{ required: true, whitespace: true }]}>
          <Input.TextArea rows={3} maxLength={1000} showCount />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={publish.isPending}>{translate('发布版本')}</Button>
      </Form>
      <Table<Release>
        style={{ marginTop: 24 }}
        rowKey={({ app, platform, version }) => `${app}-${platform}-${version}`}
        dataSource={data}
        loading={isLoading}
        scroll={{ x: 980 }}
        columns={[
          { title: translate('应用'), dataIndex: 'app', render: (_, row) => appLabels[row.app] },
          { title: translate('平台'), dataIndex: 'platform', render: (_, row) => platformLabels[row.platform] },
          { title: translate('版本'), dataIndex: 'version' },
          { title: 'SHA-256', dataIndex: 'sha256', width: 145, ellipsis: true },
          { title: translate('更新说明'), dataIndex: 'notes', ellipsis: true },
          {
            title: translate('更新链接'),
            dataIndex: 'url',
            width: 280,
            ellipsis: { showTitle: false },
            render: (url: string) => url?.startsWith('https://') ? (
              <a href={url} target="_blank" rel="noopener noreferrer" title={url}>{url}</a>
            ) : (url || '—'),
          },
          { title: translate('发布时间'), dataIndex: 'publishedAt', render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm') },
          {
            title: translate('操作'),
            key: 'actions',
            width: 80,
            render: (_, row) => (
              <Button type="link" danger disabled={remove.isPending} onClick={() => confirmDelete(row)}>
                {translate('删除')}
              </Button>
            ),
          },
        ]}
      />
    </Card>
  );
}
