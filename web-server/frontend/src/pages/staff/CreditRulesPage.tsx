import { useState } from 'react';
import { Alert, Button, Card, Form, Input, InputNumber, Modal, Select, Space, Spin, Switch, Table, Tag } from 'antd';

import { type CreditRule, type CreditSettings, useCreditSettings, useSaveCreditSettings } from '@/api/technician-credit';
import PageContainer from '@/components/PageContainer';
import { translate } from '@/i18n';

const defaultRule = { enabled: true, dailyLimit: 0, note: '' };

export default function CreditRulesPage() {
  const query = useCreditSettings();
  const save = useSaveCreditSettings();
  const [editing, setEditing] = useState<Partial<CreditRule> | null>(null);
  const [form] = Form.useForm<CreditRule>();
  const config = query.data;

  const openRule = (rule: Partial<CreditRule> = defaultRule) => {
    form.resetFields();
    form.setFieldsValue(rule);
    setEditing(rule);
  };
  const persist = (settings: CreditSettings, close = false) =>
    save.mutate(settings, { onSuccess: () => { if (close) setEditing(null); } });

  return (
    <PageContainer title={translate('技师信用分规则')} parents={[translate('系统管理')]}>
      {query.isLoading && <Spin />}
      {(query.isError || save.isError) && (
        <Alert type="error" showIcon message={translate(query.isError ? '加载失败' : '保存失败')} />
      )}
      {config && (
        <>
          <Card>
            <Form
              layout="inline"
              initialValues={config}
              onFinish={(values) => persist({ ...config, ...values })}
              style={{ rowGap: 16 }}
            >
              <Form.Item name="initial" label={translate('初始信用分')} rules={[{ required: true }]}>
                <InputNumber min={0} max={10000} precision={0} />
              </Form.Item>
              <Form.Item name="maximum" label={translate('分数上限')} rules={[{ required: true }]}>
                <InputNumber min={1} max={10000} precision={0} />
              </Form.Item>
              <Form.Item name="threshold" label={translate('停止接单阈值')} rules={[{ required: true }]}>
                <InputNumber min={0} max={10000} precision={0} />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={save.isPending}>
                {translate('保存全局设置')}
              </Button>
            </Form>
          </Card>
          <Card
            title={translate('加减分规则库')}
            extra={<Button disabled={save.isPending || config.rules.length >= Object.keys(config.events).length}
              onClick={() => openRule()}>{translate('新增规则')}</Button>}
          >
            <Table<CreditRule> rowKey="event" size="middle" dataSource={config.rules} pagination={false}
              scroll={{ x: 760 }}
              columns={[
                { title: translate('规则名称'), dataIndex: 'name', render: (name) => translate(name) },
                { title: translate('触发事件代码'), dataIndex: 'event', render: (event) => <Tag>{event}</Tag> },
                { title: translate('分值变动'), dataIndex: 'points', render: (points: number) =>
                  <Tag color={points > 0 ? 'green' : 'red'}>{points > 0 ? '+' : ''}{points}</Tag> },
                { title: translate('频率限制'), dataIndex: 'dailyLimit', render: (limit: number) =>
                  limit ? translate('每天最多 {0} 次', [limit]) : translate('不限制') },
                { title: translate('状态'), render: (_, rule) => (
                  <Switch checked={rule.enabled} disabled={save.isPending} onChange={(enabled) =>
                    persist({ ...config, rules: config.rules.map((item) =>
                      item.event === rule.event ? { ...item, enabled } : item) })} />
                ) },
                { title: translate('操作'), render: (_, rule) =>
                  <Button type="link" onClick={() => openRule(rule)}>{translate('编辑')}</Button> },
              ]}
            />
          </Card>
          <Modal
            title={translate(editing?.event ? '编辑信用分规则' : '新增规则')}
            open={editing !== null}
            forceRender
            confirmLoading={save.isPending}
            okText={translate('保存规则')}
            onCancel={() => setEditing(null)}
            onOk={() => form.submit()}
          >
            <Form<CreditRule>
              form={form}
              layout="vertical"
              onFinish={(rule) => persist({
                ...config, rules: [...config.rules.filter((item) => item.event !== editing?.event), rule],
              }, true)}
            >
              <Form.Item name="name" label={translate('规则名称')} rules={[{ required: true, whitespace: true }]}>
                <Input maxLength={80} />
              </Form.Item>
              <Form.Item name="event" label={translate('触发事件代码')} rules={[{ required: true }]}>
                <Select options={Object.entries(config.events).map(([value, label]) => ({
                  value, label: `${value} (${translate(label)})`,
                  disabled: config.rules.some((rule) => rule.event === value && rule.event !== editing?.event),
                }))} />
              </Form.Item>
              <Space align="start" wrap>
                <Form.Item name="points" label={translate('分值变动')} rules={[{
                  required: true, type: 'number', validator: (_, value) => value
                    ? Promise.resolve() : Promise.reject(new Error(translate('请输入非零整数'))),
                }]}>
                  <InputNumber min={-10000} max={10000} precision={0} />
                </Form.Item>
                <Form.Item name="dailyLimit" label={translate('每日次数上限（0 为不限）')} rules={[{ required: true }]}>
                  <InputNumber min={0} max={1000} precision={0} />
                </Form.Item>
              </Space>
              <Form.Item name="note" label={translate('规则说明')}>
                <Input.TextArea rows={3} maxLength={500} />
              </Form.Item>
              <Form.Item name="enabled" valuePropName="checked" hidden><Switch /></Form.Item>
            </Form>
          </Modal>
        </>
      )}
    </PageContainer>
  );
}
