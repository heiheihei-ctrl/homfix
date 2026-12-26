import { useState } from 'react';
import { Button, Card, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '@/api/request';
import { translate as t } from '@/i18n';

const endpoint = '/membership-cards';
const locales = [['zh', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English'], ['ms', 'Bahasa Melayu']] as const;
const kinds = { annual: '年卡', quarterly: '季卡', custom: '自定义' } as const;
type Service = { id: number; name: string; cities: string[]; standardFeeCents: number };
type Scope = { serviceId: number; uses: number; name?: string; cities?: string[] };
type CardForm = {
  names: Record<string, string>; kind: keyof typeof kinds; published: boolean; validityDays: number;
  totalUses: number; price: number; listPrice?: number | null; stock?: number | null;
  purchaseLimit?: number | null; services: Scope[]; rules?: string; terms?: string;
};
type MembershipCard = Omit<CardForm, 'price' | 'listPrice'> & { id: number; priceCents: number; listPriceCents: number | null };
const money = (cents: number) => `RM ${(cents / 100).toFixed(2)}`;

export default function MembershipCardsPage(): JSX.Element {
  const client = useQueryClient();
  const [form] = Form.useForm<CardForm>();
  const [editing, setEditing] = useState<number | null>();
  const [preview, setPreview] = useState<MembershipCard>();
  const cards = useQuery({ queryKey: ['membership-cards'], queryFn: () => request<MembershipCard[]>({ url: endpoint }) });
  const options = useQuery({ queryKey: ['membership-card-services'], queryFn: () => request<Service[]>({ url: `${endpoint}/services` }), enabled: editing !== undefined });
  const selectedServices = Form.useWatch('services', form) ?? [];
  const servicePrices = new Map((options.data ?? []).map(({ id, standardFeeCents }) => [id, standardFeeCents]));
  const serviceAmounts = selectedServices.map((row?: Partial<Scope>) => {
    const unitPrice = row?.serviceId == null ? undefined : servicePrices.get(row.serviceId);
    const uses = row?.uses;
    if (unitPrice == null || uses == null || !Number.isInteger(uses) || uses < 1) return undefined;
    return { unitPrice, uses, subtotal: unitPrice * uses };
  });
  const originalPrice = serviceAmounts.length && serviceAmounts.every((amount) => amount !== undefined)
    ? serviceAmounts.reduce((total, amount) => total + (amount?.subtotal ?? 0), 0)
    : undefined;
  const rows = cards.data ?? [];
  const published = rows.filter((card) => card.published);
  const invalidate = () => client.invalidateQueries({ queryKey: ['membership-cards'] });
  const save = useMutation({
    mutationFn: ({ price, listPrice, services, ...values }: CardForm) => request({
      url: editing == null ? endpoint : `${endpoint}/${editing}`,
      method: editing == null ? 'POST' : 'PUT',
      data: { ...values, priceCents: Math.round(price * 100), listPriceCents: listPrice == null ? null : Math.round(listPrice * 100), services: services.map(({ serviceId, uses }) => ({ serviceId, uses })) },
    }),
    onSuccess: async () => { setEditing(undefined); await invalidate(); },
  });
  const change = useMutation({
    mutationFn: ({ id, published: next }: { id: number; published?: boolean }) => request({
      url: next === undefined ? `${endpoint}/${id}` : `${endpoint}/${id}/status`,
      method: next === undefined ? 'DELETE' : 'PATCH', data: { published: next },
    }),
    onSuccess: invalidate,
  });

  function open(card?: MembershipCard) {
    form.resetFields();
    form.setFieldsValue(card ? {
      ...card, price: card.priceCents / 100, listPrice: card.listPriceCents == null ? null : card.listPriceCents / 100,
    } : { kind: 'annual', published: false, validityDays: 365, totalUses: 12, services: [] });
    setEditing(card?.id ?? null);
  }

  const required = [{ required: true, message: t('请填写此项') }];
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
        <div><Typography.Title level={4} style={{ margin: 0 }}>{t('会员次卡')}</Typography.Title>
          <Typography.Text type="secondary">{t('上架后展示在 App「我的 → 会员次卡」，仅适用于配置的服务。')}</Typography.Text></div>
        <Button type="primary" onClick={() => open()}>+ {t('新增会员卡')}</Button>
      </div>
      <Row gutter={[16, 16]}>
        {[['会员卡', rows.length], ['已上架', published.length], ['已上架年卡', published.filter((card) => card.kind === 'annual').length], ['待上架', rows.length - published.length]].map(([label, value]) => (
          <Col key={label} xs={12} lg={6}><Card><Statistic title={t(String(label))} value={value} /></Card></Col>
        ))}
      </Row>
      <Table<MembershipCard> rowKey="id" dataSource={rows} loading={cards.isPending} scroll={{ x: 950 }}
        locale={{ emptyText: cards.isError ? <Button onClick={() => void cards.refetch()}>{t('加载失败，点击重试')}</Button> : t('暂无会员卡') }}
        columns={[
          { title: t('会员卡名称'), render: (_, card) => <Typography.Text strong>{card.names.zh}</Typography.Text> },
          { title: t('类型'), render: (_, card) => <Tag color={card.kind === 'annual' ? 'blue' : 'gold'}>{t(kinds[card.kind])}</Tag> },
          { title: t('有效期'), render: (_, card) => `${card.validityDays} ${t('天')}` },
          { title: t('总次数'), dataIndex: 'totalUses' },
          { title: t('适用服务'), render: (_, card) => card.services.length },
          { title: t('售价 (RM)'), render: (_, card) => money(card.priceCents) },
          { title: t('库存'), render: (_, card) => card.stock ?? '—' },
          { title: t('状态'), render: (_, card) => <Tag color={card.published ? 'success' : 'default'}>{t(card.published ? '发放中' : '待上架')}</Tag> },
          { title: t('操作'), render: (_, card) => <Space>
            <Button type="link" size="small" onClick={() => open(card)}>{t('编辑')}</Button>
            <Button type="link" size="small" onClick={() => setPreview(card)}>{t('用户端预览')}</Button>
            <Popconfirm title={t(card.published ? '确认下架？' : '确认上架？')} onConfirm={() => change.mutateAsync({ id: card.id, published: !card.published })}>
              <Button type="link" size="small" danger={card.published} disabled={change.isPending}>{t(card.published ? '下架' : '上架')}</Button>
            </Popconfirm>
            {!card.published && <Popconfirm title={t('确认删除会员卡？')} onConfirm={() => change.mutateAsync({ id: card.id })}>
              <Button type="link" size="small" danger disabled={change.isPending}>{t('删除')}</Button>
            </Popconfirm>}
          </Space> },
        ]} />
      <Modal forceRender open={editing !== undefined} title={t(editing == null ? '新增会员卡' : '编辑会员卡')} width={720}
        onCancel={() => setEditing(undefined)} onOk={() => form.submit()} confirmLoading={save.isPending}
        cancelButtonProps={{ disabled: save.isPending }} closable={!save.isPending} maskClosable={false} keyboard={!save.isPending}
        okText={t('保存')} cancelText={t('取消')} styles={{ body: { maxHeight: '70vh', overflowY: 'auto', paddingInline: 8 } }}>
        <Form form={form} layout="vertical" onFinish={(values) => save.mutate(values)}>
          {locales.map(([locale, label]) => <Form.Item key={locale} name={['names', locale]} label={`${t('会员卡名称')} · ${label}`} rules={locale === 'zh' ? [{ required: true, whitespace: true }] : []}>
            <Input maxLength={100} />
          </Form.Item>)}
          <Row gutter={12}>
            <Col xs={24} sm={12}><Form.Item label={t('卡类型')} name="kind" rules={required}>
              <Select options={Object.entries(kinds).map(([value, label]) => ({ value, label: t(label) }))} onChange={(kind) => {
                if (kind === 'annual') form.setFieldsValue({ validityDays: 365, totalUses: 12 });
                if (kind === 'quarterly') form.setFieldsValue({ validityDays: 90, totalUses: 3 });
              }} />
            </Form.Item></Col>
            <Col xs={24} sm={12}><Form.Item label={t('状态')} name="published"><Select options={[{ value: false, label: t('待上架') }, { value: true, label: t('发放中') }]} /></Form.Item></Col>
            {([
              ['validityDays', '有效期（天）', 1, 3650, 0, true], ['totalUses', '总次数', 1, 10000, 0, true],
              ['price', '售价 (RM)', 0.01, 999999.99, 2, true], ['listPrice', '划线价 (RM)', 0.01, 999999.99, 2, false],
              ['stock', '库存', 0, 1000000, 0, false], ['purchaseLimit', '每人限购', 1, 1000000, 0, false],
            ] as const).map(([name, label, min, max, precision, mandatory]) => <Col key={name} xs={12} sm={8}>
              <Form.Item name={name} label={t(label)} rules={mandatory ? required : undefined}>
                <InputNumber min={min} max={max} precision={precision} style={{ width: '100%' }} />
              </Form.Item>
            </Col>)}
          </Row>
          <Form.Item label={t('有效期模式')}><Input value={t('购买后按配置天数有效')} readOnly /></Form.Item>
          <Typography.Title level={5}>{t('适用范围（仅以下服务可用）')}</Typography.Title>
          {options.isError && <Button onClick={() => void options.refetch()}>{t('服务加载失败，点击重试')}</Button>}
          <Form.List name="services">
            {(fields, { add, remove }) => <>
              {fields.map((field) => <Row key={field.key} gutter={8}>
                <Col xs={24} sm={12} style={{ minWidth: 0 }}><Form.Item name={[field.name, 'serviceId']} label={t('适用服务')} rules={required}>
                  <Select showSearch optionFilterProp="label" loading={options.isFetching} options={(options.data ?? []).map((service) => ({
                    value: service.id, label: `${service.name} · ${service.cities.join(' / ') || t('全部地区')}`,
                  }))} />
                </Form.Item></Col>
                <Col><Form.Item name={[field.name, 'uses']} label={t('消耗次数')} rules={required}><InputNumber min={1} precision={0} /></Form.Item></Col>
                <Col style={{ paddingTop: 29 }}><Button danger onClick={() => remove(field.name)}>{t('移除')}</Button></Col>
                {serviceAmounts[field.name] && <Col span={24} style={{ marginTop: -12, marginBottom: 12 }}>
                  <Typography.Text type="secondary">
                    {money(serviceAmounts[field.name]!.unitPrice)} × {serviceAmounts[field.name]!.uses}
                    {' = '}{money(serviceAmounts[field.name]!.subtotal)}
                  </Typography.Text>
                </Col>}
              </Row>)}
              <Button type="dashed" onClick={() => add({ uses: 1 })} style={{ width: '100%', marginBottom: 16 }}>+ {t('添加服务')}</Button>
            </>}
          </Form.List>
          <div style={{ marginBottom: 16 }}>
            <Typography.Text strong>
              {t('原价')} {originalPrice === undefined ? '—' : money(originalPrice)}
            </Typography.Text>
          </div>
          <Form.Item name="rules" label={t('使用规则说明（展示在用户端）')}><Input.TextArea rows={3} maxLength={2000} /></Form.Item>
          <Form.Item name="terms" label={t('购买协议 / 备注')}><Input.TextArea rows={2} maxLength={2000} /></Form.Item>
        </Form>
      </Modal>
      <Modal open={!!preview} title={t('用户端预览')} footer={null} onCancel={() => setPreview(undefined)}>
        {preview && <Card title={preview.names.zh} extra={money(preview.priceCents)}>
          <p>{t(kinds[preview.kind])} · {preview.validityDays} {t('天')} · {preview.totalUses} {t('次')}</p>
          <ul>{preview.services.map((service) => <li key={service.serviceId}>{service.name} · {service.uses} {t('次')}</li>)}</ul>
          <p style={{ whiteSpace: 'pre-wrap' }}>{preview.rules}</p><p style={{ whiteSpace: 'pre-wrap' }}>{preview.terms}</p>
        </Card>}
      </Modal>
    </Space>
  );
}
