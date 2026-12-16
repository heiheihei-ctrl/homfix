import { translate } from '@/i18n';
import { useEffect, useState, type ReactNode } from "react";
import {
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Form,
  Image,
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
} from "antd";
import type { TableColumnsType } from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import PageContainer from "@/components/PageContainer";
import { AfterSaleDialog, canHandleAfterSale } from "./AfterSaleDialog";
import {
  useDeleteManagementRecord,
  useManagementRecords,
  useManagementReviewPhotos,
  useSaveManagementRecord,
  type ManagementRecord,
} from "@/api/modules";

export type ManagementFieldType =
  | "text"
  | "number"
  | "tags"
  | "select"
  | "textarea"
  | "date"
  | "datetime"
  | "time"
  | "dateRange"
  | "timeRange";

export function managementTranslations(
  key: string, label: string, type: 'text' | 'textarea' = 'text',
): ManagementField[] {
  return [
    { key: key + 'ZhTw', label: label + ' · 繁體中文', type },
    { key: key + 'En', label: label + ' · English', type },
    { key: key + 'Ms', label: label + ' · Bahasa Melayu', type },
  ];
}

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
  renderInput?: (record?: ManagementRecord) => ReactNode;
  fullWidth?: boolean;
}

export interface ManagementColumn {
  key: string;
  title: string;
  width?: number;
  align?: "left" | "right";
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
  allowCreate?: boolean;
  review?: boolean;
  toolbar?: ReactNode;
  wideForm?: boolean;
  readOnly?: boolean;
  embedded?: boolean;
  recordLabel?: string;
  filterRow?: (row: ManagementRecord) => boolean;
  editLabel?: (row: ManagementRecord) => string;
  editable?: (row: ManagementRecord) => boolean;
  allowDelete?: boolean;
  refreshInterval?: number;
}

const DATE_FORMAT = "YYYY-MM-DD";
const DATETIME_FORMAT = "YYYY-MM-DD HH:mm";
const TIME_FORMAT = "HH:mm";

type RangeValue = [Dayjs | null, Dayjs | null] | null;

const parseDayjs = (value: unknown): Dayjs | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const parsed = dayjs(String(value));
  return parsed.isValid() ? parsed : undefined;
};

const parseTime = (value: unknown): Dayjs | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const matched = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!matched) return undefined;
  return dayjs()
    .hour(Number(matched[1]))
    .minute(Number(matched[2]))
    .second(0)
    .millisecond(0);
};

const parseDateRange = (value: unknown): RangeValue => {
  if (value === undefined || value === null || value === "") return null;
  const parts = String(value)
    .split(/\s*(?:~|至|—|–)\s*/)
    .filter(Boolean);
  if (parts.length < 2) return null;
  const start = parseDayjs(parts[0]);
  const end = parseDayjs(parts[1]);
  return start && end ? [start, end] : null;
};

const parseTimeRange = (value: unknown): RangeValue => {
  if (value === undefined || value === null || value === "") return null;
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
      case "date":
      case "datetime":
        values[field.key] = parseDayjs(value);
        break;
      case "time":
        values[field.key] = parseTime(value);
        break;
      case "dateRange":
        values[field.key] = parseDateRange(value);
        break;
      case "timeRange":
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
    case "date":
      return value ? (value as Dayjs).format(DATE_FORMAT) : "";
    case "datetime":
      return value ? (value as Dayjs).format(DATETIME_FORMAT) : "";
    case "time":
      return value ? (value as Dayjs).format(TIME_FORMAT) : "";
    case "dateRange": {
      const [start, end] = (value as RangeValue) ?? [null, null];
      return start && end
        ? `${start.format(DATE_FORMAT)} ~ ${end.format(DATE_FORMAT)}`
        : "";
    }
    case "timeRange": {
      const [start, end] = (value as RangeValue) ?? [null, null];
      return start && end
        ? `${start.format(TIME_FORMAT)}-${end.format(TIME_FORMAT)}`
        : "";
    }
    default:
      return value;
  }
};

function defaultRender(field: ManagementField, value: unknown): ReactNode {
  if (value === undefined || value === null || value === "")
    return <span>-</span>;
  if (field.type === "tags" && Array.isArray(value)) {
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
  if (field.type === "date" || field.type === "datetime") {
    const parsed = parseDayjs(value);
    if (parsed)
      return parsed.format(
        field.type === "date" ? DATE_FORMAT : DATETIME_FORMAT,
      );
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
  addLabel = translate('新增记录'),
  allowCreate = true,
  review = false,
  toolbar,
  wideForm,
  readOnly = false,
  embedded = false,
  recordLabel = title,
  filterRow,
  editLabel,
  editable,
  allowDelete = true,
  refreshInterval,
}: ManagementPageProps): JSX.Element {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [open, setOpen] = useState(false);
  const [, refreshClock] = useState(0);
  useEffect(() => {
    if (!refreshInterval) return;
    const timer = window.setInterval(() => refreshClock((tick) => tick + 1), refreshInterval);
    return () => window.clearInterval(timer);
  }, [refreshInterval]);
  const [editing, setEditing] = useState<ManagementRecord | null>(null);
  const editingReadOnly = Boolean(editing && editable && !editable(editing));
  const [reviewId, setReviewId] = useState<string>();
  const [ticketDialog, setTicketDialog] = useState<{ id: string; mode: 'view' | 'handle' }>();
  const [rejectReason, setRejectReason] = useState("");
  const withdrawal = module === "withdrawals";
  const summary = module === "worker-certs" || module === "worker-credentials";
  const { data, isLoading } = useManagementRecords(module, summary);
  const save = useSaveManagementRecord(module);
  const remove = useDeleteManagementRecord(module);
  const rows = data?.items ?? [];
  const ticket = ticketDialog && rows.find((record) => record.id === ticketDialog.id);
  const reviewRecord = rows.find((record) => record.id === reviewId);
  const needsPhotos = summary && Number(reviewRecord?.photoCount) > 0;
  const photoQuery = useManagementReviewPhotos(module, needsPhotos ? reviewId : undefined);
  const photosReady = !needsPhotos || photoQuery.isSuccess;
  const canReview = Boolean(
    reviewRecord && ((!withdrawal && !reviewRecord.status) || reviewRecord.status === "PENDING"),
  );
  const photos = needsPhotos ? photoQuery.data?.photos : reviewRecord?.photos;
  const reviewPhotos = Array.isArray(photos)
    ? photos.filter(
        (photo): photo is string =>
          typeof photo === "string" &&
          /^(data:image\/|\/uploads\/|https?:\/\/)/.test(photo),
      )
    : [];

  const decideReview = async (status: "APPROVED" | "REJECTED") => {
    if (!reviewRecord || !canReview || save.isPending || !photosReady) return;
    try {
      await save.mutateAsync({
        id: reviewRecord.id,
        data: withdrawal ? {
          status: status === "APPROVED" ? "PAID" : "REJECTED",
          note: rejectReason.trim(),
        } : {
          // Older servers require the existing certificate name on review requests.
          ...(module === "worker-certs" && typeof reviewRecord.name === "string"
            ? { name: reviewRecord.name }
            : {}),
          status,
          rejectReason: status === "REJECTED" ? rejectReason.trim() : "",
        },
      });
      message.success(status === "REJECTED" ? translate('已驳回') : withdrawal ? translate('已打款') : translate('审核通过'));
      setReviewId(undefined);
    } catch {
      // The API client displays the failure. Keep the dialog open for another attempt.
    }
  };

  const fieldMap = new Map(fields.map((field) => [field.key, field]));

  const tableColumns: TableColumnsType<ManagementRecord> = [
    ...columns.map((column) => {
      const field = fieldMap.get(column.key) ?? {
        key: column.key,
        label: column.title,
      };
      return {
        title: column.title,
        dataIndex: column.key,
        width: column.width,
        align: column.align,
        render: (value: unknown, record: ManagementRecord) =>
          column.render
            ? column.render(value, record)
            : defaultRender(field, value),
      };
    }),
    {
      title: translate('操作'),
      key: "actions",
      width: 130,
      fixed: "right",
      render: (_: unknown, record: ManagementRecord) =>
        module === "after-sales" ? (
          <Space size={4}>
            <Button type="link" size="small" onClick={() => setTicketDialog({ id: record.id, mode: 'view' })}>
              {translate('查看')}
            </Button>
            <Button type="link" size="small"
              disabled={!canHandleAfterSale(record)}
              onClick={() => setTicketDialog({ id: record.id, mode: 'handle' })}
            >
              {translate('处理')}
            </Button>
          </Space>
        ) : review ? (
          <Button
            type="link"
            size="small"
            onClick={() => {
              setRejectReason("");
              setReviewId(record.id);
            }}
          >
            {!record.status || record.status === "PENDING" ? translate('审核') : translate('查看')}
          </Button>
        ) : (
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
              {editLabel?.(record) ?? translate('编辑')}
            </Button>
            {allowDelete && <Popconfirm
              title={translate('确认删除这条记录？')}
              okText={translate('删除')}
              cancelText={translate('取消')}
              onConfirm={() =>
                remove.mutate(record.id, {
                  onSuccess: () => message.success(translate('已删除')),
                })
              }
            >
              <Button
                type="link"
                size="small"
                danger
                icon={<DeleteOutlined />}
              />
            </Popconfirm>}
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
      title={embedded ? undefined : title}
      parents={parents}
      description={description}
      extra={!readOnly && allowCreate ? (
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {addLabel}
        </Button>
      ) : null}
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
        {toolbar ? <div style={{ marginBottom: 16 }}>{toolbar}</div> : null}
        <Table<ManagementRecord>
          rowKey="id"
          size="middle"
          loading={isLoading}
          dataSource={filterRow ? rows.filter(filterRow) : rows}
          scroll={{
            x: Math.max(
              720,
              columns.reduce((sum, item) => sum + (item.width ?? 140), 0) + 130,
            ),
          }}
          pagination={{ pageSize: 10, showTotal: (total) => translate('共 {0} 条', [total]) }}
          locale={{ emptyText: allowCreate && !readOnly ? translate('暂无数据，点击右上角新增') : translate('暂无数据') }}
          columns={readOnly ? tableColumns.filter((column) => column.key !== "actions") : tableColumns}
        />
      </Card>

      {module === 'after-sales' && ticketDialog && ticket && (
        <AfterSaleDialog key={ticket.id} record={ticket} mode={ticketDialog.mode}
          onClose={() => setTicketDialog(undefined)} />
      )}

      {review ? (
        <Modal
          open={Boolean(reviewRecord)}
          title={canReview ? title : translate('查看{0}记录', [title])}
          onCancel={() => setReviewId(undefined)}
          maskClosable={!save.isPending}
          closable={!save.isPending}
          footer={
            canReview ? (
              [
                <Button
                  key="cancel"
                  disabled={save.isPending}
                  onClick={() => setReviewId(undefined)}
                >
                  {translate('取消')}
                </Button>,
                <Button
                  key="reject"
                  danger
                  disabled={save.isPending || !photosReady}
                  onClick={() => void decideReview("REJECTED")}
                >
                  {translate('驳回')}
                </Button>,
                <Button
                  key="approve"
                  type="primary"
                  disabled={!photosReady}
                  loading={save.isPending}
                  onClick={() => void decideReview("APPROVED")}
                >
                  {withdrawal ? translate('确认已打款') : translate('审核通过')}
                </Button>,
              ]
            ) : (
              <Button onClick={() => setReviewId(undefined)}>{translate('关闭')}</Button>
            )
          }
        >
          {reviewRecord ? (
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              <Descriptions
                size="small"
                column={1}
                items={fields
                  .filter(
                    (field) =>
                      reviewRecord[field.key] !== undefined &&
                      reviewRecord[field.key] !== "",
                  )
                  .map((field) => ({
                    key: field.key,
                    label: field.label,
                    children:
                      columns
                        .find((column) => column.key === field.key)
                        ?.render?.(reviewRecord[field.key], reviewRecord) ??
                      defaultRender(field, reviewRecord[field.key]),
                  }))}
              />
              {needsPhotos && !photosReady ? (
                <Button loading={photoQuery.isFetching} onClick={() => void photoQuery.refetch()}>
                  {photoQuery.isError ? translate('重试') : translate('加载中')}
                </Button>
              ) : null}
              {reviewPhotos.length ? (
                <Image.PreviewGroup>
                  <Space wrap>
                    {reviewPhotos.map((photo, index) => (
                      <Image
                        key={index}
                        src={photo}
                        alt={translate('审核材料 {0}', [index + 1])}
                        width={96}
                        height={72}
                        style={{ objectFit: "cover" }}
                      />
                    ))}
                  </Space>
                </Image.PreviewGroup>
              ) : null}
              {canReview ? (
                <Input.TextArea
                  aria-label={withdrawal ? translate('审核备注') : translate('驳回原因')}
                  placeholder={withdrawal ? translate('审核备注') : translate('驳回原因（选填）')}
                  maxLength={500}
                  value={rejectReason}
                  onChange={(event) => setRejectReason(event.target.value)}
                />
              ) : null}
            </Space>
          ) : null}
        </Modal>
      ) : null}

      <Modal
        open={open && !readOnly}
        title={editing ? `${editLabel?.(editing) ?? translate('编辑')}${recordLabel}` : translate('新增{0}', [recordLabel])}
        width={wideForm ? 760 : undefined}
        okText={translate('保存')}
        cancelText={translate('取消')}
        confirmLoading={save.isPending}
        okButtonProps={{ disabled: editingReadOnly }}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          disabled={editingReadOnly}
          style={wideForm ? {
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
            columnGap: 16,
          } : undefined}
          onFinish={(values: Record<string, unknown>) => {
            if (editingReadOnly) return;
            // 编辑时保留表单未暴露的字段（如 technicianId / 照片 / 提交时间），避免审核操作丢数据
            const hidden = editing
              ? Object.fromEntries(
                  Object.entries(editing).filter(
                    ([key]) => key !== "id" && !fieldMap.has(key),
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
                message.success(translate('已保存'));
                setOpen(false);
              })
              .catch(() => undefined);
          }}
        >
          {fields.map((field) => {
            const rules = field.required
              ? [{ required: true, message: translate('请填写{0}', [field.label]) }]
              : [];
            return (
              <Form.Item
                key={field.key}
                name={field.key}
                label={field.label}
                rules={rules}
                initialValue={field.initialValue}
                style={field.fullWidth ? { gridColumn: "1 / -1" } : undefined}
              >
                {field.renderInput ? field.renderInput(editing ?? undefined) : field.type === "number" ? (
                  <InputNumber
                    style={{ width: "100%" }}
                    min={field.min ?? 0}
                    max={field.max}
                    precision={field.precision}
                    placeholder={field.placeholder}
                  />
                ) : field.type === "date" ? (
                  <DatePicker
                    style={{ width: "100%" }}
                    format={DATE_FORMAT}
                    placeholder={field.placeholder ?? translate('请选择日期')}
                  />
                ) : field.type === "datetime" ? (
                  <DatePicker
                    style={{ width: "100%" }}
                    showTime={{ format: "HH:mm" }}
                    format={DATETIME_FORMAT}
                    placeholder={field.placeholder ?? translate('请选择日期时间')}
                  />
                ) : field.type === "time" ? (
                  <TimePicker
                    style={{ width: "100%" }}
                    format={TIME_FORMAT}
                    minuteStep={5}
                    placeholder={field.placeholder ?? translate('请选择时间')}
                  />
                ) : field.type === "dateRange" ? (
                  <DatePicker.RangePicker
                    style={{ width: "100%" }}
                    format={DATE_FORMAT}
                    placeholder={[translate('开始日期'), translate('结束日期')]}
                  />
                ) : field.type === "timeRange" ? (
                  <TimePicker.RangePicker
                    style={{ width: "100%" }}
                    format={TIME_FORMAT}
                    minuteStep={5}
                    placeholder={[translate('开始时间'), translate('结束时间')]}
                  />
                ) : field.type === "tags" ? (
                  <Select
                    mode={field.options ? "multiple" : "tags"}
                    options={field.options}
                    optionFilterProp={field.options ? "label" : undefined}
                    tokenSeparators={[","]}
                    placeholder={field.placeholder ?? translate('输入后回车')}
                  />
                ) : field.type === "select" ? (
                  <Select
                    options={field.options}
                    placeholder={field.placeholder ?? translate('请选择{0}', [field.label])}
                  />
                ) : field.type === "textarea" ? (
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
