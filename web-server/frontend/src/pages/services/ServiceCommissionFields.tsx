import { translate } from '@/i18n';
import { Alert, Card, Col, Form, InputNumber, Row, Segmented, Select, Space } from 'antd';
import type { FormInstance } from 'antd';
import type { ServiceForm } from './acceptance-fields';
import type { ServiceCommission } from '@/api/modules';

const defaults: ServiceCommission = {
  laborFee: 0,
  designerMode: 'RATIO',
  designerFixedAmount: 0,
  designerRate: 5,
  designerBase: 'LABOR_FEE',
  technicianMode: 'RATIO',
  technicianFixedAmount: 0,
  technicianRate: 25,
  technicianBase: 'LABOR_FEE',
  platformRate: 10,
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
    platformRate: item?.platformRate ?? defaults.platformRate,
  };
}

const fullWidth = { width: '100%' };
const percentRules = [{ required: true }, { type: 'number' as const, min: 0, max: 100 }];
const amountRules = [{ required: true }, { type: 'number' as const, min: 0 }];
const bases = [
  { value: 'ORDER_TOTAL', label: translate('订单总金额') },
  { value: 'LABOR_FEE', label: translate('服务手工费') },
];

function RecipientFields({
  form,
  recipient,
}: {
  form: FormInstance<ServiceForm>;
  recipient: 'designer' | 'technician';
}): JSX.Element {
  const mode = Form.useWatch(`${recipient}Mode`, form) ?? 'RATIO';
  return (
    <Card size="small" title={recipient === 'designer' ? translate('设计师费用') : translate('技师费用')}>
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
            <Form.Item name={`${recipient}Rate`} label={translate('比例')} rules={percentRules}>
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
}: {
  form: FormInstance<ServiceForm>;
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
      <RecipientFields form={form} recipient="designer" />
      <RecipientFields form={form} recipient="technician" />
      <Card size="small" title={translate('平台管理费')}>
        <Form.Item
          name="platformRate"
          label={translate('订单总金额的比例')}
          dependencies={['designerMode', 'designerBase', 'designerRate',
            'technicianMode', 'technicianBase', 'technicianRate']}
          rules={[
            ...percentRules,
            ({ getFieldValue }) => ({
              validator(_, value: number) {
                const orderRate = (role: 'designer' | 'technician') =>
                  getFieldValue(`${role}Mode`) === 'RATIO' &&
                  getFieldValue(`${role}Base`) === 'ORDER_TOTAL'
                    ? Number(getFieldValue(`${role}Rate`) ?? 0)
                    : 0;
                return Number(value) + orderRate('designer') + orderRate('technician') > 100
                  ? Promise.reject(new Error(translate('按订单总金额计算的比例合计不能超过 100%')))
                  : Promise.resolve();
              },
            }),
          ]}
        >
          <InputNumber min={0} max={100} precision={2} addonAfter="%" />
        </Form.Item>
      </Card>
      <Alert type="info" message={translate('业务中心分得扣除设计师、技师和平台管理费后的余额。')} />
    </Space>
  );
}
