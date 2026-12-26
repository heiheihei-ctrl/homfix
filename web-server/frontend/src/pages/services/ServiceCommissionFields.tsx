import { translate } from '@/i18n';
import { Alert, Card, Col, Form, InputNumber, Row, Segmented, Select, Space } from 'antd';
import type { FormInstance } from 'antd';
import type { ServiceForm } from './acceptance-fields';
import type { ServiceCommission } from '@/api/modules';

const defaults: ServiceCommission = {
  laborFee: 0,
  designerMode: 'RATIO',
  designerFixedAmount: 0,
  designerRate: 10,
  designerBase: 'LABOR_FEE',
  technicianMode: 'RATIO',
  technicianFixedAmount: 0,
  technicianRate: 70,
  technicianBase: 'LABOR_AND_VISIT',
  projectManagerMode: 'RATIO',
  projectManagerFixedAmount: 0,
  projectManagerRate: 0,
  projectManagerBase: 'ORDER_TOTAL',
};

export const commissionFields = Object.keys(defaults) as Array<keyof ServiceCommission>;

export function commissionValues(item?: Partial<ServiceCommission>): ServiceCommission {
  return {
    laborFee: item?.laborFee ?? defaults.laborFee,
    designerMode: item?.designerMode ?? defaults.designerMode,
    designerFixedAmount: item?.designerFixedAmount ?? defaults.designerFixedAmount,
    designerRate: item?.designerRate ?? defaults.designerRate,
    designerBase: item?.designerBase ?? defaults.designerBase,
    technicianMode: item?.technicianMode ?? defaults.technicianMode,
    technicianFixedAmount: item?.technicianFixedAmount ?? defaults.technicianFixedAmount,
    technicianRate: item?.technicianRate ?? defaults.technicianRate,
    technicianBase: item?.technicianBase ?? defaults.technicianBase,
    projectManagerMode: item?.projectManagerMode ?? defaults.projectManagerMode,
    projectManagerFixedAmount: item?.projectManagerFixedAmount ?? defaults.projectManagerFixedAmount,
    projectManagerRate: item?.projectManagerRate ?? defaults.projectManagerRate,
    projectManagerBase: item?.projectManagerBase ?? defaults.projectManagerBase,
  };
}

const fullWidth = { width: '100%' };
const percentRules = [{ required: true }, { type: 'number' as const, min: 0, max: 100 }];
const amountRules = [{ required: true }, { type: 'number' as const, min: 0 }];
const bases = [
  { value: 'ORDER_TOTAL', label: translate('订单总金额') },
  { value: 'LABOR_FEE', label: translate('服务手工费') },
  { value: 'LABOR_AND_VISIT', label: translate('服务手工费＋上门费') },
];

function RecipientFields({
  form,
  recipient,
  renovation,
}: {
  form: FormInstance<ServiceForm>;
  recipient: 'designer' | 'technician' | 'projectManager';
  renovation: boolean;
}): JSX.Element {
  const mode = Form.useWatch(`${recipient}Mode`, form) ?? 'RATIO';
  return (
    <Card size="small" title={recipient === 'designer' ? translate('设计师费用')
      : recipient === 'technician' ? translate('技师费用') : translate('项目经理费用')}>
      <Form.Item name={`${recipient}Mode`}>
        <Segmented
          options={[
            { value: 'FIXED', label: translate('固定金额') },
            { value: 'RATIO', label: translate('按比例') },
          ]}
        />
      </Form.Item>
      {mode === 'FIXED' ? (
        <Form.Item name={`${recipient}FixedAmount`} label={translate('固定金额')} rules={amountRules}>
          <InputNumber min={0} precision={2} addonBefore="RM" style={fullWidth} />
        </Form.Item>
      ) : (
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name={`${recipient}Rate`} label={translate('比例')} dependencies={['designerBase', 'technicianBase', 'projectManagerBase',
                'designerMode', 'technicianMode', 'projectManagerMode', 'designerRate', 'technicianRate', 'projectManagerRate']}
              rules={[...percentRules, ({ getFieldValue }) => ({
                async validator() {
                  const rate = (role: string) => getFieldValue(role + 'Mode') === 'RATIO' &&
                    getFieldValue(role + 'Base') === 'ORDER_TOTAL' ? Number(getFieldValue(role + 'Rate')) : 0;
                  if (rate('designer') + rate('technician') + (renovation ? rate('projectManager') : 0) > 100) {
                    throw new Error(translate('按订单总金额计算的比例合计不能超过 100%'));
                  }
                },
              })]}>
              <InputNumber min={0} max={100} precision={2} addonAfter="%" style={fullWidth} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name={`${recipient}Base`} label={translate('计算基数')} rules={[{ required: true }]}>
              <Select options={bases} />
            </Form.Item>
          </Col>
        </Row>
      )}
    </Card>
  );
}

export default function ServiceCommissionFields({
  form,
  renovation = false,
}: {
  form: FormInstance<ServiceForm>;
  renovation?: boolean;
}): JSX.Element {
  return (
    <Space direction="vertical" size={12} style={{ ...fullWidth, marginBottom: 20 }}>
      <Form.Item
        name="laborFee"
        label={translate('服务手工费')}
        extra={translate('填 0 时，按订单报价中的手工费计算。')}
        rules={amountRules}
        style={{ marginBottom: 0 }}
      >
        <InputNumber min={0} precision={2} addonBefore="RM" />
      </Form.Item>
      <RecipientFields form={form} recipient="designer" renovation={renovation} />
      <RecipientFields form={form} recipient="technician" renovation={renovation} />
      {renovation && <RecipientFields form={form} recipient="projectManager" renovation={renovation} />}
      <Alert type="info" message={renovation
        ? translate('平台获得订单总金额扣除设计师、技师和项目经理费用后的余额。')
        : translate('平台获得订单总金额扣除设计师和技师费用后的余额。')} />
    </Space>
  );
}
