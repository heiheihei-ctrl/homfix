import { useState } from 'react';
import { App, Button, Card, Form, Input, Modal, Popconfirm, Space, Table } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { skillChoices, useSaveManagementRecord, useSkillDictionary } from '@/api/modules';
import PageContainer from '@/components/PageContainer';

export default function SkillDictionaryPage({ readOnly = false }: { readOnly?: boolean }): JSX.Element {
  const { message } = App.useApp();
  const dictionary = useSkillDictionary();
  const save = useSaveManagementRecord('skill-dictionary');
  const configured = skillChoices(dictionary.data?.items[0]?.skills).map(({ value }) => value);
  const [draft, setDraft] = useState<string[]>();
  const [adding, setAdding] = useState(false);
  const [form] = Form.useForm<{ name: string }>();
  const skills = draft ?? configured;
  const locked = dictionary.isLoading || dictionary.isError || save.isPending;

  const saveDraft = () => {
    if (!draft) return;
    save.mutate({ data: { skills: draft } }, {
      onSuccess: async () => {
        await dictionary.refetch();
        setDraft(undefined);
        message.success('技能字典已保存');
      },
    });
  };

  return (
    <PageContainer
      title="技能字典"
      extra={!readOnly ? (
        <Space wrap>
          <Button icon={<PlusOutlined />} disabled={locked} onClick={() => {
            form.resetFields();
            setAdding(true);
          }}>
            新增技能
          </Button>
          <Button type="primary" disabled={!draft || locked} loading={save.isPending} onClick={saveDraft}>
            保存修改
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
          locale={{ emptyText: dictionary.isError ? '技能字典加载失败，请刷新重试' : '暂无技能' }}
          pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 项` }}
          columns={[
            { title: '技能名称', dataIndex: 'name' },
            ...(readOnly ? [] : [{
              title: '操作', key: 'actions', width: 120,
              render: (_: unknown, { name }: { name: string }) => (
                <Popconfirm
                  title={`移除「${name}」？`}
                  description="保存后将从可选技能中移除，已有引用会保留。"
                  onConfirm={() => setDraft(skills.filter((skill) => skill !== name))}
                  okText="移除"
                  cancelText="取消"
                  disabled={locked}
                >
                  <Button type="link" danger size="small" disabled={locked}>移除</Button>
                </Popconfirm>
              ),
            }]),
          ]}
        />
      </Card>
      <Modal open={adding && !readOnly} title="新增技能" okText="添加" cancelText="取消"
        onOk={() => form.submit()} onCancel={() => setAdding(false)}>
        <Form form={form} layout="vertical" onFinish={({ name }) => {
          setDraft([...skills, name.trim()]);
          setAdding(false);
        }}>
          <Form.Item name="name" label="技能名称" rules={[
            { required: true, whitespace: true, message: '请输入技能名称' },
            { validator: (_, value: string = '') => {
              if (/[,，]/.test(value)) return Promise.reject(new Error('技能名称不能包含逗号'));
              if (skills.some((skill) => skill.toLowerCase() === value.trim().toLowerCase())) {
                return Promise.reject(new Error('该技能已存在'));
              }
              if (skills.length >= 100) return Promise.reject(new Error('最多配置 100 项技能'));
              return Promise.resolve();
            } },
          ]}>
            <Input maxLength={40} placeholder="例如 装修木工" />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
