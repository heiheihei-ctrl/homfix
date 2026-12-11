import { useState } from 'react';
import { Alert, Button, Card, Col, Form, Input, InputNumber, Modal, Row, Space, Statistic, Table, Tag } from 'antd';
import dayjs from 'dayjs';

import { type CreditEntry, useAdjustCredit, useCreditLedger } from '@/api/technician-credit';
import { translate } from '@/i18n';

interface Adjustment {
  points: number;
  reason: string;
  orderNo?: string;
}

export function TechnicianCreditPanel({ id, linked, orderCount }: {
  id: number;
  linked: boolean;
  orderCount: number;
}) {
  const query = useCreditLedger(id);
  const adjust = useAdjustCredit(id);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<Adjustment>();
  const credit = query.data;
  const eligible = credit && credit.score >= credit.threshold;

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {query.isError && <Alert type="error" showIcon message={translate('加载失败')} />}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}>
          <Card loading={query.isLoading}>
            {credit && (
              <Space direction="vertical">
                <Statistic title={translate('当前信用分')} value={credit.score} suffix={`/ ${credit.maximum}`} />
                <Tag color={eligible ? 'green' : 'red'}>{translate(eligible ? '正常接单' : '已停止接单')}</Tag>
                <span>{translate('初始分 {0}，停止接单阈值 {1}', [credit.initial, credit.threshold])}</span>
              </Space>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={16}>
          <Card loading={query.isLoading} style={{ height: '100%' }}>
            <Row gutter={[16, 16]}>
              <Col span={8}><Statistic title={translate('近30天累计加分')} value={credit?.added ?? 0} /></Col>
              <Col span={8}><Statistic title={translate('近30天累计扣分')} value={credit?.deducted ?? 0} /></Col>
              <Col span={8}><Statistic title={translate('历史总单量')} value={orderCount} /></Col>
            </Row>
          </Card>
        </Col>
      </Row>
      <Card
        title={translate('信用分变动流水')}
        extra={<Button disabled={!linked || !credit} onClick={() => {
          form.resetFields();
          adjust.reset();
          setOpen(true);
        }}>{translate('手动调整信用分')}</Button>}
      >
        <Table<CreditEntry> rowKey="id" size="middle" dataSource={credit?.entries}
          loading={query.isLoading} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 840 }}
          columns={[
            { title: translate('时间'), dataIndex: 'at', render: (value) => dayjs(value).format('YYYY-MM-DD HH:mm') },
            { title: translate('变动类型 / 规则'), dataIndex: 'name', render: (name) => translate(name) },
            { title: translate('分值变动'), dataIndex: 'delta', render: (delta: number) => (
              <Tag color={delta < 0 ? 'red' : delta > 0 ? 'green' : 'default'}>{delta > 0 ? '+' : ''}{delta}</Tag>
            ) },
            { title: translate('当前信用分'), dataIndex: 'after' },
            { title: translate('关联订单号'), dataIndex: 'orderNo', render: (value) => value || '—' },
            { title: translate('备注说明'), dataIndex: 'reason', render: (value) => value || '—' },
            { title: translate('操作人'), dataIndex: 'actor', render: (value) =>
              value === 'System' ? translate('系统自动') : value },
          ]}
        />
      </Card>
      <Modal title={translate('手动调整信用分')} open={open} forceRender onCancel={() => setOpen(false)}
        okText={translate('确认调整')} confirmLoading={adjust.isPending} onOk={() => form.submit()}>
        {adjust.isError && <Alert type="error" showIcon message={translate('保存失败')} />}
        <Form form={form} layout="vertical" onFinish={(values) =>
          adjust.mutate(values, { onSuccess: () => setOpen(false) })}>
          <Form.Item name="points" label={translate('调整分值（正数加分，负数扣分）')} rules={[{
            required: true, validator: (_, value) => value
              ? Promise.resolve() : Promise.reject(new Error(translate('请输入非零整数'))),
          }]}>
            <InputNumber min={-10000} max={10000} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label={translate('调整原因')} rules={[{ required: true, whitespace: true }]}>
            <Input.TextArea rows={4} maxLength={500} />
          </Form.Item>
          <Form.Item name="orderNo" label={translate('关联订单号')}>
            <Input maxLength={32} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}
