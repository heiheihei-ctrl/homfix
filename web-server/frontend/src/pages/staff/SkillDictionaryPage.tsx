import { translate } from '@/i18n';
import { LocalizedFields } from '@/components/LocalizedFields';
import { useState } from 'react';
import { App, Button, Card, Form, Input, Modal, Popconfirm, Space, Table } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { skillChoices, useSaveManagementRecord, useSkillDictionary } from '@/api/modules';
import PageContainer from '@/components/PageContainer';

type SkillLabels = Record<string, Partial<Record<'zh-TW' | 'en' | 'ms', string>>>;

export default function SkillDictionaryPage({ readOnly = false }: { readOnly?: boolean }): JSX.Element {
  const { message } = App.useApp();
  const dictionary = useSkillDictionary();
  const save = useSaveManagementRecord('skill-dictionary');
  const configured = skillChoices(dictionary.data?.items[0]?.skills).map(({ value }) => value);
  const [draft, setDraft] = useState<string[]>();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [draftLabels, setDraftLabels] = useState<SkillLabels>();
  const [form] = Form.useForm<{ name: string; labels: SkillLabels[string] }>();
  const skills = draft ?? configured;
  const labels = draftLabels ?? (dictionary.data?.items[0]?.labels as SkillLabels | undefined) ?? {};
  const locked = dictionary.isLoading || dictionary.isError || save.isPending;

  const saveDraft = () => {
    if (!draft && !draftLabels) return;
    save.mutate({ data: { skills, labels } }, {
      onSuccess: async () => {
        await dictionary.refetch();
        setDraft(undefined);
        setDraftLabels(undefined);
        message.success(translate('技能字典已保存'));
      },
    });
  };

  return (
    <PageContainer
      title={translate('技能字典')}
      extra={!readOnly ? (
        <Space wrap>
          <Button icon={<PlusOutlined />} disabled={locked} onClick={() => {
            setEditing(undefined);
            form.resetFields();
            setAdding(true);
          }}>
            {translate('新增技能')}
          </Button>
          <Button type="primary" disabled={(!draft && !draftLabels) || locked} loading={save.isPending} onClick={saveDraft}>
            {translate('保存修改')}
          </Button>
        </Space>
      ) : null}
    >
      <Card variant="borderless">
        <Table
          rowKey="name"
          size="middle"
          loading={dictionary.isLoading}
          dataSource={skills.map((name) => ({ name }))}
          locale={{ emptyText: dictionary.isError ? translate('技能字典加载失败，请刷新重试') : translate('暂无技能') }}
          pagination={{ pageSize: 10, showTotal: (total) => translate('共 {0} 项', [total]) }}
          columns={[
            { title: '简体中文', dataIndex: 'name' },
            { title: '繁體中文', render: (_, { name }) => labels[name]?.['zh-TW'] || '—' },
            { title: 'English', render: (_, { name }) => labels[name]?.en || '—' },
            { title: 'Bahasa Melayu', render: (_, { name }) => labels[name]?.ms || '—' },
            ...(readOnly ? [] : [{
              title: translate('操作'), key: 'actions', width: 120,
              render: (_: unknown, { name }: { name: string }) => (
                <Space>
                  <Button type="link" size="small" disabled={locked} onClick={() => {
                    setEditing(name);
                    form.resetFields();
                    form.setFieldsValue({ name, labels: labels[name] ?? {} });
                    setAdding(true);
                  }}>{translate('编辑')}</Button>
                  <Popconfirm
                  title={translate('移除「{0}」？', [name])}
                  description={translate('保存后将从可选技能中移除，已有引用会保留。')}
                  onConfirm={() => setDraft(skills.filter((skill) => skill !== name))}
                  okText={translate('移除')}
                  cancelText={translate('取消')}
                  disabled={locked}
                >
                  <Button type="link" danger size="small" disabled={locked}>{translate('移除')}</Button>
                  </Popconfirm>
                </Space>
              ),
            }]),
          ]}
        />
      </Card>
      <Modal open={adding && !readOnly} title={translate(editing ? '编辑技能' : '新增技能')} okText={translate(editing ? '保存' : '添加')} cancelText={translate('取消')}
        onOk={() => form.submit()} onCancel={() => setAdding(false)}>
        <Form form={form} layout="vertical" onFinish={({ name, labels: entries }) => {
          const key = editing ?? name.trim();
          if (!editing) setDraft([...skills, key]);
          setDraftLabels({ ...labels, [key]: entries ?? {} });
          setAdding(false);
        }}>
          <Form.Item name="name" label={translate('技能名称') + ' · 简体中文'} rules={editing ? [] : [
            { required: true, whitespace: true, message: translate('请输入技能名称') },
            { validator: (_, value: string = '') => {
              if (/[,，]/.test(value)) return Promise.reject(new Error(translate('技能名称不能包含逗号')));
              if (skills.some((skill) => skill.toLowerCase() === value.trim().toLowerCase())) {
                return Promise.reject(new Error(translate('该技能已存在')));
              }
              if (skills.length >= 100) return Promise.reject(new Error(translate('最多配置 100 项技能')));
              return Promise.resolve();
            } },
          ]}>
            <Input disabled={!!editing} maxLength={40} placeholder={translate('例如 装修木工')} />
          </Form.Item>
          <LocalizedFields label={translate('技能名称')} maxLength={80}
            fields={{ 'zh-TW': ['labels', 'zh-TW'], en: ['labels', 'en'], ms: ['labels', 'ms'] }} />
        </Form>
      </Modal>
    </PageContainer>
  );
}
