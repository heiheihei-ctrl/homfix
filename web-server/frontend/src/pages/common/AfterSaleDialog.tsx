import {
  Alert, App, Button, Descriptions, Form, Image, Input, InputNumber, Modal,
  Radio, Space, Steps, Tag,
} from 'antd';
import dayjs from 'dayjs';
import { isValidElement } from 'react';
import { useHandleAfterSale, type AfterSaleDecision, type ManagementRecord } from '@/api/modules';
import { translate } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { formatCurrency } from '@/utils/format';

const decisions = {
  DECLINE: translate('不予处理'),
  REWORK: translate('返工维修'),
  COMPENSATE: translate('红包赔偿'),
};
const issueTypes: Record<string, string> = {
  quality: translate('施工质量'),
  material: translate('材料问题'),
  incomplete: translate('未按约定完成'),
  other: translate('其他问题'),
};
const reworkStatuses: Record<string, string> = {
  AWAITING_APPOINTMENT: translate('待客户预约'),
  SCHEDULED: translate('待上门'),
  IN_PROGRESS: translate('返修中'),
  COMPLETED: translate('待验收'),
};
const refundStatuses: Record<string, string> = {
  PENDING: translate('退款中'),
  FAILED: translate('退款失败'),
  REFUNDED: translate('已退款'),
};

export function canHandleAfterSale(record: ManagementRecord) {
  return !record.cancelled && (!record.status || record.status === 'OPEN' || record.status === 'PROCESSING') &&
    (!record.decision || (record.decision === 'COMPENSATE' && record.refundStatus === 'FAILED'));
}

export function afterSaleStatus(record: ManagementRecord) {
  if (record.cancelled) return <Tag>{translate('已取消')}</Tag>;
  if (record.decision === 'REWORK') {
    return record.status === 'DONE' ? <Tag color="success">{translate('售后完成')}</Tag> :
      <Tag color="processing">{reworkStatuses[String(record.reworkStatus)]}</Tag>;
  }
  if (record.status === 'DONE') return <Tag color="success">{translate('已解决')}</Tag>;
  if (record.status === 'PROCESSING') return <Tag color="processing">{translate('处理中')}</Tag>;
  return <Tag color="warning">{translate('待处理')}</Tag>;
}

export function afterSaleOutcome(record: Record<string, unknown>) {
  if (record.decision === 'DECLINE') return decisions.DECLINE;
  if (record.decision === 'REWORK') {
    return decisions.REWORK;
  }
  if (record.decision === 'COMPENSATE') {
    return [decisions.COMPENSATE, refundStatuses[String(record.refundStatus)]].filter(Boolean).join(' · ');
  }
  return '—';
}

function photos(value: unknown) {
  if (!Array.isArray(value)) return null;
  const urls = value.filter((src): src is string =>
    typeof src === 'string' && /^(data:image\/|\/uploads\/|https?:\/\/)/.test(src));
  if (!urls.length) return null;
  return (
    <Image.PreviewGroup>
      <Space wrap>
        {urls.map((src, i) => <Image src={src} key={i} width={64} height={64} style={{ objectFit: 'cover' }} />)}
      </Space>
    </Image.PreviewGroup>
  );
}

function date(value: unknown) {
  return typeof value === 'string' && dayjs(value).isValid() ? dayjs(value).format('YYYY-MM-DD HH:mm') : null;
}

export function AfterSaleDialog({ record, mode, onClose }: {
  record: ManagementRecord;
  mode: 'view' | 'handle';
  onClose: () => void;
}) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<AfterSaleDecision>();
  const decision = Form.useWatch('decision', form);
  const handle = useHandleAfterSale();
  const role = useAuthStore((state) => state.user?.role);
  const mayRefund = role === 'admin' || role === 'manager' || role === 'branch';
  const editing = mode === 'handle' && canHandleAfterSale(record);
  const hasOrder = Boolean(String(record.orderNo ?? '').trim());
  const refundId = typeof record.refundId === 'string' ? record.refundId : undefined;
  const refundable = typeof record.refundableAmount === 'number' ? record.refundableAmount : undefined;
  const reworkRestriction = !hasOrder ? translate('未关联订单，无法派工或退款。') :
    record.hasVisitSlot === false || (typeof record.warrantyUntil === 'string' &&
      !dayjs(record.warrantyUntil).isAfter(dayjs()))
      ? translate('返工需要原技师，且质保期内须有可预约时段。') : undefined;
  const refundRestriction = !hasOrder ? translate('未关联订单，无法派工或退款。') :
    !mayRefund ? translate('当前账号无退款权限。') :
      refundable === 0 ? translate('原订单暂无可退金额。') : undefined;
  const restriction = decision === 'REWORK' ? reworkRestriction :
    decision === 'COMPENSATE' ? refundRestriction : undefined;
  const checkin = record.reworkCheckin as { at?: string; photos?: string[] } | undefined;
  const work = record.reworkCompletion as {
    at?: string; note?: string; photos?: string[]; oldPartPhotos?: string[];
  } | undefined;
  const info = [
    [translate('售后工单号'), record.id, 'filled'],
    [translate('关联订单号'), record.orderNo || record.name || '—'],
    [translate('状态'), afterSaleStatus(record)],
    [translate('客户姓名'), record.customerName || '—'],
    [translate('联系电话'), record.phone || '—'],
    [translate('服务项目'), record.serviceName || '—'],
    [translate('申请时间'), date(record.createdAt)],
    [translate('服务地址'), record.address, 'filled'],
    [translate('问题类型'), issueTypes[String(record.issueType)]],
    [translate('问题描述'), record.issue, 'filled'],
    [translate('现场照片'), photos(record.photos), 'filled'],
    [translate('原技师'), record.technicianName],
    [translate('质保截止'), date(record.warrantyUntil)],
    [translate('处理人'), record.handler],
    [translate('处理方式'), record.decision && afterSaleOutcome(record)],
    [translate('不予处理原因'), record.decisionReason, 'filled'],
    [translate('预约时间'), date(record.appointmentAt)],
    [translate('上门打卡'), date(checkin?.at)],
    [translate('打卡照片'), photos(checkin?.photos), 'filled'],
    [translate('提交复验时间'), date(work?.at)],
    [translate('售后完结时间'), date(record.resolvedAt)],
    [translate('完工说明'), work?.note, 'filled'],
    [translate('完工照片'), photos(work?.photos), 'filled'],
    [translate('旧件照片'), photos(work?.oldPartPhotos), 'filled'],
    [translate('赔偿金额'), record.decision === 'COMPENSATE' && formatCurrency(Number(record.amount), 2)],
    [translate('商户退款单号'), record.refundId, 'filled'],
    [translate('平台申请号'), record.applyNo, 'filled'],
    [translate('处理备注'), record.note, 'filled'],
  ] as const;

  function submit(data: AfterSaleDecision) {
    if (handle.isPending) return;
    handle.mutate({ id: record.id, data }, {
      onSuccess: (updated) => {
        if (updated.refundNeedsSync === true) message.warning(translate('支付平台暂未确认结果，请稍后同步退款状态'));
        else if (updated.refundStatus === 'FAILED') message.error(translate('退款失败'));
        else message.success(afterSaleOutcome(updated));
        onClose();
      },
    });
  }

  function confirm(data: AfterSaleDecision) {
    if (!editing || restriction) return;
    if (data.decision === 'DECLINE') {
      submit({ decision: 'DECLINE', reason: data.reason.trim() });
    } else if (data.decision === 'REWORK') {
      submit({ decision: 'REWORK' });
    } else if (data.decision === 'COMPENSATE' && (refundable === undefined || data.amount <= refundable)) {
      modal.confirm({
        title: translate('确认原路退款？'),
        content: translate('将从订单 {0} 原路退回 {1} 给客户。', [record.orderNo, formatCurrency(data.amount, 2)]),
        okText: translate('确认退款'),
        cancelText: translate('取消'),
        onOk: () => submit({
          decision: 'COMPENSATE', amount: data.amount,
          ...(record.refundStatus === 'FAILED' ? { previousRefundId: refundId } : {}),
        }),
      });
    }
  }

  return (
    <Modal
      open width={760}
      title={editing ? translate('处理售后工单') : translate('售后工单')}
      styles={{ body: { maxHeight: '65vh', overflowY: 'auto' } }}
      onCancel={onClose}
      closable={!handle.isPending} maskClosable={!handle.isPending} keyboard={!handle.isPending}
      cancelButtonProps={{ disabled: handle.isPending }}
      okText={translate('确认处理')} cancelText={translate('取消')}
      okButtonProps={{ disabled: !decision || !!restriction }}
      onOk={() => form.submit()} confirmLoading={handle.isPending}
      footer={editing ? undefined : null}
    >
      {record.decision === 'REWORK' && !record.cancelled && (
        <Steps size="small" labelPlacement="vertical" style={{ marginBottom: 16 }}
          current={record.status === 'DONE' ? 5 : record.reworkStatus === 'COMPLETED' ? 3 :
            record.reworkStatus === 'AWAITING_APPOINTMENT' ? 1 : 2}
          items={['用户报修', '审核与处理', '上门返修', '用户复验', '售后完结'].map(title => ({ title: translate(title) }))} />
      )}
      <Descriptions column={2} size="small" bordered styles={{ content: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }}
        items={info.filter(([, value]) => value).map(([label, value, span]) => ({
          key: label, label, span,
          children: isValidElement(value) ? value : String(value),
        }))} />
      {record.decision === 'COMPENSATE' && record.refundStatus === 'PENDING' && mayRefund && refundId && (
        <Button type="primary" style={{ marginTop: 16 }} loading={handle.isPending}
          onClick={() => submit({ decision: 'COMPENSATE', amount: Number(record.amount), syncRefundId: refundId })}>
          {translate('同步退款状态')}
        </Button>
      )}
      <Form form={form} layout="vertical" preserve={false} onFinish={confirm} disabled={handle.isPending}>
        {editing && <>
          <Form.Item name="decision" label={translate('处理方式')} style={{ marginTop: 16 }}
            rules={[{ required: true, message: translate('请选择处理方式') }]}>
            <Radio.Group>
              <Space wrap>
                <Radio value="DECLINE">{decisions.DECLINE}</Radio>
                <Radio value="REWORK">{decisions.REWORK}</Radio>
                <Radio value="COMPENSATE">{decisions.COMPENSATE}</Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
          {decision === 'DECLINE' && (
            <Form.Item name="reason" label={translate('不予处理原因')}
              extra={translate('提交后客户可查看原因，售后将标记为已解决。')}
              rules={[{ required: true, whitespace: true, message: translate('请填写不予处理原因') }]}>
              <Input.TextArea maxLength={1000} showCount rows={3} />
            </Form.Item>
          )}
          {restriction && <Alert type="warning" showIcon message={restriction} />}
          {decision === 'REWORK' && !restriction && <Alert type="info" showIcon
            message={translate('售后保持处理中。客户在质保期内预约上门时间，系统自动派原技师返工。')} />}
          {decision === 'COMPENSATE' && !restriction && (
            <Form.Item name="amount" label={translate('赔偿金额')}
              extra={refundable === undefined ? undefined :
                translate('从原订单原路退款，单笔最高可退 {0}。', [formatCurrency(refundable, 2)])}
              rules={[{
                required: true, type: 'number', min: 0.01, max: refundable,
                message: refundable === undefined ? undefined :
                  translate('请输入 0.01 至 {0} 之间的金额', [refundable.toFixed(2)]),
              }]}>
              <InputNumber prefix="RM" style={{ width: '100%' }} step={0.01} precision={2} />
            </Form.Item>
          )}
        </>}
      </Form>
    </Modal>
  );
}
