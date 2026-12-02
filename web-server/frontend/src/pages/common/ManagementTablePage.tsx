import { useEffect, useState, type ReactNode } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  TimePicker,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import PageContainer from '@/components/PageContainer';
import {
  useDeleteManagementRecord,
  useManagementRecords,
  useSaveManagementRecord,
  type ManagementRecord,
} from '@/api/modules';

export type ManagementFieldType =
  | 'text'
  | 'number'
  | 'tags'
  | 'select'
  | 'textarea'
  | 'date'
  | 'datetime'
  | 'time'
  | 'dateRange'
  | 'timeRange';

export interface ManagementField {
  key: string;
  label: string;
  type?: ManagementFieldType;
  options?: Array<{ label: string; value: string }>;
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
  precision?: number;
  /** 新增时的默认值（编辑时以数据库记录为准） */
  initialValue?: string | number;
}

export interface ManagementColumn {
  key: string;
  title: string;
  width?: number;
  align?: 'left' | 'right';
  render?: (value: unknown, record: ManagementRecord) => ReactNode;
}

export interface ManagementStat {
  title: string;
  value: (rows: ManagementRecord[]) => number;
  prefix?: string;
  suffix?: string;
  precision?: number;
}

export interface ManagementPageProps {
  module: string;
  title: string;
  description: string;
  parents?: string[];
  fields: ManagementField[];
  columns: ManagementColumn[];
  stats?: ManagementStat[];
  addLabel?: string;
}

const DATE_FORMAT = 'YYYY-MM-DD';
const DATETIME_FORMAT = 'YYYY-MM-DD HH:mm';
const TIME_FORMAT = 'HH:mm';

type RangeValue = [Dayjs | null, Dayjs | null] | null;

const parseDayjs = (value: unknown): Dayjs | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = dayjs(String(value));
  return parsed.isValid() ? parsed : undefined;
};

const parseTime = (value: unknown): Dayjs | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const matched = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!matched) return undefined;
  return dayjs()
    .hour(Number(matched[1]))
    .minute(Number(matched[2]))
    .second(0)
    .millisecond(0);
};

const parseDateRange = (value: unknown): RangeValue => {
  if (value === undefined || value === null || value === '') return null;
  const parts = String(value)
    .split(/\s*(?:~|至|—|–)\s*/)
    .filter(Boolean);
  if (parts.length < 2) return null;
  const start = parseDayjs(parts[0]);
  const end = parseDayjs(parts[1]);
  return start && end ? [start, end] : null;
};

const parseTimeRange = (value: unknown): RangeValue => {
  if (value === undefined || value === null || value === '') return null;
  const parts = String(value)
    .split(/\s*[-~至—–]\s*/)
    .filter(Boolean);
  if (parts.length < 2) return null;
  const start = parseTime(parts[0]);
  const end = parseTime(parts[1]);
  return start && end ? [start, end] : null;
};

/** 数据库里的字符串 -> 表单控件需要的 Dayjs 值 */
const toFormValues = (
  record: ManagementRecord,
  fields: ManagementField[],
): Record<string, unknown> => {
  const values: Record<string, unknown> = { ...record };
  for (const field of fields) {
    const value = record[field.key];
    switch (field.type) {
      case 'date':
      case 'datetime':
        values[field.key] = parseDayjs(value);
        break;
      case 'time':
        values[field.key] = parseTime(value);
        break;
      case 'dateRange':
        values[field.key] = parseDateRange(value);
        break;
      case 'timeRange':
        values[field.key] = parseTimeRange(value);
        break;
      default:
        break;
    }
  }
  return values;
};

/** 表单控件值 -> 数据库存储的字符串 */
const encodeFieldValue = (field: ManagementField, value: unknown): unknown => {
  switch (field.type) {
    case 'date':
      return value ? (value as Dayjs).format(DATE_FORMAT) : '';
    case 'datetime':
      return value ? (value as Dayjs).format(DATETIME_FORMAT) : '';
    case 'time':
      return value ? (value as Dayjs).format(TIME_FORMAT) : '';
    case 'dateRange': {
      const [start, end] = (value as RangeValue) ?? [null, null];
      return start && end ? `${start.format(DATE_FORMAT)} ~ ${end.format(DATE_FORMAT)}` : '';
    }
    case 'timeRange': {
      const [start, end] = (value as RangeValue) ?? [null, null];
      return start && end ? `${start.format(TIME_FORMAT)}-${end.format(TIME_FORMAT)}` : '';
    }
    default:
      return value;
  }
};

function defaultRender(field: ManagementField, value: unknown): ReactNode {
  if (value === undefined || value === null || value === '') return <span>-</span>;
  if (field.type === 'tags' && Array.isArray(value)) {
    return (
      <Space size={[4, 4]} wrap>
        {value.map((item) => (
          <Tag key={String(item)} bordered={false}>
            {String(item)}
          </Tag>
        ))}
      </Space>
    );
  }
  if (field.type === 'date' || field.type === 'datetime') {
    const parsed = parseDayjs(value);
    if (parsed) return parsed.format(field.type === 'date' ? DATE_FORMAT : DATETIME_FORMAT);
  }
  return String(value);
}

/**
 * 后台通用业务记录页。
 * 数据全部读写 PostgreSQL 的 management_records 表，页面内不再保留演示数组。
 */
export default function ManagementTablePage({
  module,
  title,
  description,
  parents,
  fields,
  columns,
  stats,
  addLabel = '新增记录',
}: ManagementPageProps): JSX.Element {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ManagementRecord | null>(null);
  const { data, isLoading } = useManagementRecords(module);
  const save = useSaveManagementRecord(module);
  const remove = useDeleteManagementRecord(module);
  const rows = data?.items ?? [];

  const fieldMap = new Map(fields.map((field) => [field.key, field]));

  const tableColumns: TableColumnsType<ManagementRecord> = [
    ...columns.map((column) => {
      const field = fieldMap.get(column.key) ?? { key: column.key, label: column.title };
      return {
        title: column.title,
        dataIndex: column.key,
        width: column.width,
        align: column.align,
        render: (value: unknown, record: ManagementRecord) =>
          column.render ? column.render(value, record) : defaultRender(field, value),
      };
    }),
    {
      title: '操作',
      key: 'actions',
      width: 130,
      fixed: 'right',
      render: (_: unknown, record: ManagementRecord) => (
        <Space size={4}>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setEditing(record);
              form.setFieldsValue(toFormValues(record, fields));
              setOpen(true);
            }}
          >
            编辑
          </Button>
          <Popconfirm
            title="确认删除这条记录？"
            okText="删除"
            cancelText="取消"
            onConfirm={() =>
              remove.mutate(record.id, {
                onSuccess: () => message.success('已删除'),
              })
            }
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  useEffect(() => {
    if (!open) form.resetFields();
  }, [open, form]);

  const openCreate = (): void => {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  };

  return (
    <PageContainer
      title={title}
      parents={parents}
      description={description}
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {addLabel}
        </Button>
      }
    >
      {stats?.length ? (
        <Row gutter={[16, 16]}>
          {stats.map((stat) => (
            <Col xs={24} sm={8} key={stat.title}>
              <Card variant="borderless">
                <Statistic
                  title={stat.title}
                  value={stat.value(rows)}
                  prefix={stat.prefix}
                  suffix={stat.suffix}
                  precision={stat.precision}
                />
              </Card>
            </Col>
          ))}
        </Row>
      ) : null}

      <Card variant="borderless">
        <Table<ManagementRecord>
          rowKey="id"
          size="middle"
          loading={isLoading}
          dataSource={rows}
          scroll={{ x: Math.max(720, columns.reduce((sum, item) => sum + (item.width ?? 140), 0) + 130) }}
          pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
          locale={{ emptyText: '暂无数据，点击右上角新增' }}
          columns={tableColumns}
        />
      </Card>

      <Modal
        open={open}
        title={editing ? `编辑${title}` : `新增${title}`}
        okText="保存"
        cancelText="取消"
        confirmLoading={save.isPending}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={(values: Record<string, unknown>) => {
            // 编辑时保留表单未暴露的字段（如 technicianId / 照片 / 提交时间），避免审核操作丢数据
            const hidden = editing
              ? Object.fromEntries(
                  Object.entries(editing).filter(
                    ([key]) => key !== 'id' && !fieldMap.has(key),
                  ),
                )
              : {};
            // 日期/时间控件返回 Dayjs，落库前统一转成字符串
            const payload: Record<string, unknown> = { ...values };
            for (const field of fields) {
              payload[field.key] = encodeFieldValue(field, values[field.key]);
            }
            save
              .mutateAsync({ id: editing?.id, data: { ...hidden, ...payload } })
              .then(() => {
                message.success('已保存');
                setOpen(false);
              })
              .catch(() => undefined);
          }}
        >
          {fields.map((field) => {
            const rules = field.required ? [{ required: true, message: `请填写${field.label}` }] : [];
            return (
              <Form.Item
                key={field.key}
                name={field.key}
                label={field.label}
                rules={rules}
                initialValue={field.initialValue}
              >
                {field.type === 'number' ? (
                  <InputNumber
                    style={{ width: '100%' }}
                    min={field.min ?? 0}
                    max={field.max}
                    precision={field.precision}
                    placeholder={field.placeholder}
                  />
                ) : field.type === 'date' ? (
                  <DatePicker
                    style={{ width: '100%' }}
                    format={DATE_FORMAT}
                    placeholder={field.placeholder ?? '请选择日期'}
                  />
                ) : field.type === 'datetime' ? (
                  <DatePicker
                    style={{ width: '100%' }}
                    showTime={{ format: 'HH:mm' }}
                    format={DATETIME_FORMAT}
                    placeholder={field.placeholder ?? '请选择日期时间'}
                  />
                ) : field.type === 'time' ? (
                  <TimePicker
                    style={{ width: '100%' }}
                    format={TIME_FORMAT}
                    minuteStep={5}
                    placeholder={field.placeholder ?? '请选择时间'}
                  />
                ) : field.type === 'dateRange' ? (
                  <DatePicker.RangePicker
                    style={{ width: '100%' }}
                    format={DATE_FORMAT}
                    placeholder={['开始日期', '结束日期']}
                  />
                ) : field.type === 'timeRange' ? (
                  <TimePicker.RangePicker
                    style={{ width: '100%' }}
                    format={TIME_FORMAT}
                    minuteStep={5}
                    placeholder={['开始时间', '结束时间']}
                  />
                ) : field.type === 'tags' ? (
                  <Select mode="tags" tokenSeparators={[',']} placeholder={field.placeholder ?? '输入后回车'} />
                ) : field.type === 'select' ? (
                  <Select options={field.options} placeholder={field.placeholder ?? `请选择${field.label}`} />
                ) : field.type === 'textarea' ? (
                  <Input.TextArea rows={3} placeholder={field.placeholder} />
                ) : (
                  <Input placeholder={field.placeholder} />
                )}
              </Form.Item>
            );
          })}
        </Form>
      </Modal>
    </PageContainer>
  );
}
