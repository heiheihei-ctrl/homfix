import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Drawer,
  Empty,
  Image,
  Row,
  Space,
  Steps,
  Table,
  Tag,
  Timeline,
  Typography,
  Upload,
  message,
} from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Order } from "@/api/modules";
import { request } from "@/api/request";
import { OrderRefundReview } from "./OrderRefundReview";
import {
  ORDER_STATUS,
  SERVICE_CATEGORY,
  type OrderStatus,
} from "@/constants/enums";
import { formatCurrency } from "@/utils/format";

const { Text } = Typography;

function DesignUpload({ orderId, onUploaded }: {
  orderId: number;
  onUploaded?: (order: Order) => void;
}): JSX.Element {
  const queryClient = useQueryClient();
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("读取图片失败"));
        reader.readAsDataURL(file);
      });
      return request<Order>({ url: `/orders/${orderId}/design`, method: "PATCH", data: { dataUrl } });
    },
    onSuccess: (order) => {
      onUploaded?.(order);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void message.success("设计图已上传，等待客户确认");
    },
  });

  return (
    <Upload
      accept="image/png,image/jpeg,image/webp"
      showUploadList={false}
      beforeUpload={(file) => {
        if (file.size > 3 * 1024 * 1024) {
          void message.error("单张设计图不能超过 3 MB");
        } else {
          upload.mutate(file);
        }
        return false;
      }}
    >
      <Button loading={upload.isPending}>上传设计图</Button>
    </Upload>
  );
}

type Doc = Record<string, unknown>;

interface Props {
  order: Order | null;
  onClose: () => void;
  onReviewed?: (updated: Order) => void;
  canUploadDesign?: boolean;
}

/** 流程动作代码 -> 中文，用于流程日志 */
const ACTION_LABEL: Record<string, string> = {
  submitted: "客户下单",
  cancel: "客户取消订单",
  reschedule: "客户改约时间",
  approve_quote: "客户确认报价",
  decline_repair: "客户拒绝维修",
  sign_contract: "客户签署合同",
  accept_work: "客户验收并确认尾款",
  confirm_design: "客户确认设计图",
  confirm_material: "客户完成材料验收",
  approve_addition: "客户确认增项",
  reject_addition: "客户拒绝增项",
  request_after_sale: "客户申请售后",
  cancel_after_sale: "客户取消售后",
  pay: "客户完成支付",
  checkin: "技师到场打卡",
  survey_checkin: "技师上门勘测",
  design_checkin: "设计师到场打卡",
  construction_checkin: "技师上门施工",
  "submit-survey-quote": "提交勘测方案、费用和材料",
  verify: "师傅完成三重核验",
  detect: "师傅提交标准检测",
  quote: "师傅提交报价",
  complete: "师傅提交完工",
  log: "师傅提交施工日志",
  addition: "师傅发起增项",
  unable: "师傅上报无法维修",
  design: "设计师上传设计图",
  survey: "提交勘测报告",
  "main-material": "确认主材型号",
  accept: "接单",
  reject: "拒单",
  start: "开始作业",
};

const STATE_LABEL: Record<string, string> = {
  repair_quote: "待确认方案与材料",
  pay_first: "待支付首付款",
  material_confirm: "待材料验收",
  construction: "施工中",
  repairing: "维修中",
  repair_acceptance: "待客户验收",
  acceptance: "待客户验收",
  completed: "已完成",
  refund_pending: "待退款",
  after_sale: "售后处理中",
};

const PAYMENT_STATUS: Record<string, { label: string; color: string }> = {
  scheduled: { label: "待到付款节点", color: "default" },
  skipped: { label: "无需支付", color: "default" },
  paid: { label: "已支付", color: "success" },
  pending: { label: "待支付", color: "warning" },
  refunded: { label: "已退款", color: "error" },
  frozen: { label: "冻结中", color: "default" },
  released: { label: "已释放", color: "success" },
};

const ADDITION_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: "待确认", color: "warning" },
  approved: { label: "已确认", color: "success" },
  rejected: { label: "已拒绝", color: "error" },
};

function asDoc(value: unknown): Doc {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Doc)
    : {};
}

function docArray(value: unknown): Doc[] {
  return Array.isArray(value) ? value.map(asDoc) : [];
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function readText(value: unknown): string {
  if (typeof value === "string") return value;
  const doc = asDoc(value);
  return String(doc["zh-CN"] ?? doc.zh ?? doc.en ?? "");
}

function numberValue(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateText(value: unknown, withTime = true): string {
  if (!value) return "-";
  const parsed = dayjs(String(value));
  return parsed.isValid()
    ? parsed.format(withTime ? "YYYY-MM-DD HH:mm" : "YYYY-MM-DD")
    : "-";
}

function uniqueImages(...groups: string[][]): string[] {
  return [...new Set(groups.flat().filter(Boolean))];
}

function PaymentTag({ status }: { status: unknown }): JSX.Element {
  const config = PAYMENT_STATUS[String(status)] ?? {
    label: String(status || "未知"),
    color: "default",
  };
  return (
    <Tag bordered={false} color={config.color}>
      {config.label}
    </Tag>
  );
}

function PhotoGroup({
  title,
  images,
}: {
  title: string;
  images: string[];
}): JSX.Element {
  return (
    <div style={{ minHeight: 74 }}>
      <Space size={6} style={{ marginBottom: 6 }}>
        <Text strong>{title}</Text>
        <Tag bordered={false}>{images.length} 张</Tag>
      </Space>
      {images.length ? (
        <Image.PreviewGroup>
          <Space size={6} wrap>
            {images.map((src) => (
              <Image
                key={src}
                src={src}
                width={84}
                height={64}
                style={{ objectFit: "cover", borderRadius: 6 }}
              />
            ))}
          </Space>
        </Image.PreviewGroup>
      ) : (
        <Text type="secondary" style={{ fontSize: 12 }}>
          暂无照片
        </Text>
      )}
    </div>
  );
}

export default function OrderDetailDrawer({
  order,
  onClose,
  onReviewed,
  canUploadDesign,
}: Props): JSX.Element {
  if (!order) {
    return <Drawer open={false} onClose={onClose} />;
  }

  const mobile = asDoc(order.mobileData);
  const task = asDoc(order.taskData);
  const materials = asDoc(mobile.materialSelection);
  const quote = asDoc(task.quote);
  const repairQuote = { ...asDoc(mobile.repairQuote), ...quote };
  const payments = docArray(mobile.payments);
  const paidPayments = payments.filter(
    (payment) => String(payment.status) === "paid",
  );
  const additions = docArray(mobile.additions).length
    ? docArray(mobile.additions)
    : docArray(task.additions);
  const state = String(
    mobile.state ??
      (order.status === "COMPLETED" ? "completed" : "repair_dispatched"),
  );
  const isRenovation = String(mobile.type ?? "") === "renovation";
  const designFiles = stringArray(mobile.designFiles ?? task.designFiles);
  const survey = asDoc(task.surveyResult);
  const detection = asDoc(task.detection);
  const surveyTask = asDoc(task.surveyArchive);
  const checkin = asDoc(surveyTask.checkin ?? task.checkin);
  const worksheet = asDoc(task.worksheet);
  const afterSale = asDoc(mobile.afterSale);
  const category = SERVICE_CATEGORY[order.category];

  // ---------------- 流程节点 ----------------
  const stateRank = (() => {
    if (isRenovation) {
      if (state === "repair_dispatched") return 0;
      if (state === "repair_quote") return 2;
      if (state === "pay_first")
        return mobile.contractNo && mobile.contractSigned !== true ? 3 : 5;
      if (state === "design_confirm") return 4;
      if (state === "material_confirm") return mobile.materialConfirmed === true ? 7 : 6;
      if (state === "construction" || state === "repairing") return 8;
      if (state === "repair_acceptance" || state === "acceptance") return 9;
      if (state === "completed" || state === "after_sale") return 10;
      return 0;
    }
    if (state === "repair_dispatched") return 0;
    if (state === "repair_quote") return 2;
    if (state === "pay_first") return 3;
    if (state === "repairing" || state === "construction") return 4;
    if (state === "repair_acceptance" || state === "acceptance") return 5;
    if (state === "completed" || state === "after_sale") return 6;
    return 0;
  })();

  const firstPayment = payments.find((payment) => payment.id === "first");
  const materialPayment = payments.find((payment) => payment.id === "material");
  const finalPayment = payments.find((payment) => payment.id === "final");
  const paidFirst = payments.some(
    (payment) =>
      String(payment.status) === "paid" &&
      ["service", "repair", "first", "deposit"].includes(String(payment.id)),
  );
  const surveySubmitted = state === "repair_quote" || stateRank > 2;
  const quoteDone =
    String(quote.status) === "confirmed" ||
    Boolean(mobile.quoteAmount) ||
    stateRank > 2;
  const contractDone =
    mobile.contractSigned === true ||
    (!mobile.contractNo && stateRank > 3) ||
    stateRank > 4;
  const designDone = mobile.designConfirmed === true;
  const materialDone = mobile.materialConfirmed === true || stateRank > 6;
  const secondPaid = materialPayment
    ? ["paid", "skipped"].includes(String(materialPayment.status))
    : Boolean(mobile.secondPaymentPaid) ||
      paidPayments.length >= 2 ||
      stateRank > 7;
  const workDone = stateRank >= (isRenovation ? 8 : 4);
  const acceptanceDone =
    order.status === "COMPLETED" ||
    Boolean(mobile.acceptedAt) ||
    (task.status === "waiting_confirm" && task.phase !== "design") ||
    stateRank >= (isRenovation ? 9 : 5);
  const completed = order.status === "COMPLETED" || state === "completed";

  const renovationSteps = [
    {
      title: "已预约",
      done: true,
      detail: `预约 ${dateText(order.scheduledAt)} · 下单 ${dateText(order.createdAt)}`,
    },
    {
      title: "勘测",
      done: surveySubmitted,
      detail: Object.keys(survey).length
        ? `诊断：${readText(survey.diagnosis)}；预估 ${formatCurrency(numberValue(survey.estimatedPrice), 2)}`
        : checkin.at
          ? `到场打卡 ${dateText(checkin.at)}${surveySubmitted ? "" : "，等待提交勘测方案、费用和材料"}`
          : "等待师傅上门勘测",
    },
    {
      title: "确认方案与材料",
      done: quoteDone,
      detail: Object.keys(quote).length
        ? `报价合计 ${formatCurrency(numberValue(quote.total) || numberValue(mobile.quoteAmount), 2)}；状态：${String(quote.status ?? "-")}`
        : "等待提交方案与报价",
    },
    {
      title: "签约",
      done: contractDone,
      detail: mobile.contractNo
        ? `合同号 ${String(mobile.contractNo)}；${mobile.contractSigned ? `已签署 ${dateText(mobile.contractSignedAt)}` : "待客户签署"}`
        : "等待确认方案后生成合同",
    },
    {
      title: "确认设计图",
      done: designDone,
      detail: designFiles.length
        ? `设计文件 ${designFiles.length} 份${mobile.designConfirmed ? "，客户已确认" : "，待客户确认"}`
        : mobile.designConfirmed
          ? "客户已确认设计图"
          : "等待上传/确认设计图",
    },
    {
      title: "付首付款",
      done:
        paidFirst ||
        firstPayment?.status === "skipped" ||
        stateRank > (isRenovation ? 5 : 3),
      detail:
        firstPayment?.status === "skipped"
          ? "首付款为 RM 0.00，无需支付"
          : paidFirst
            ? `已收 ${formatCurrency(
                firstPayment
                  ? numberValue(firstPayment.amount)
                  : paidPayments.reduce(
                      (sum, payment) => sum + numberValue(payment.amount),
                      0,
                    ),
                2,
              )}`
            : "待客户支付首付款",
    },
    {
      title: "材料验收",
      done: materialDone,
      detail: task.mainMaterial
        ? `主材型号：${String(task.mainMaterial)}${mobile.materialConfirmed ? "，客户已验收" : "，待客户验收"}`
        : mobile.materialConfirmed
          ? "客户已完成材料验收"
          : "等待主材到场并验收",
    },
    {
      title: "二期付款",
      done: secondPaid,
      detail:
        materialPayment?.status === "skipped"
          ? "二期材料款无需支付"
          : secondPaid
            ? "二期款项已收"
            : "等待二期付款",
    },
    {
      title: "施工",
      done: workDone,
      detail: task.status
        ? `工单状态：${String(task.status)}；现场照片 ${
            uniqueImages(stringArray(asDoc(task.photos).during)).length
          } 张`
        : "等待进场施工",
    },
    {
      title: "验收尾款",
      done:
        acceptanceDone &&
        (!finalPayment ||
          ["paid", "skipped"].includes(String(finalPayment.status))),
      detail:
        finalPayment?.status === "pending"
          ? `待付尾款 ${formatCurrency(numberValue(finalPayment.amount), 2)}`
          : mobile.acceptedAt
            ? `客户验收 ${dateText(mobile.acceptedAt)}，尾款已结清`
            : task.status === "waiting_confirm"
              ? "师傅已完工，等待客户验收"
              : "等待完工验收与尾款",
    },
    {
      title: "已完成",
      done: completed,
      detail: mobile.warrantyUntil
        ? `质保至 ${dateText(mobile.warrantyUntil, false)}`
        : completed
          ? "订单已完成"
          : "待完成",
    },
  ];

  const repairSteps = [
    renovationSteps[0],
    renovationSteps[1],
    renovationSteps[2],
    renovationSteps[5],
    renovationSteps[8],
    renovationSteps[9],
    renovationSteps[10],
  ];

  const steps = isRenovation ? renovationSteps : repairSteps;
  const currentIndex = steps.findIndex((step) => !step.done);
  const currentStep =
    completed || state === "after_sale"
      ? steps.length
      : stateRank > 0
        ? stateRank
        : Math.max(0, currentIndex);
  const statusLabel = (() => {
    if (order.status === "CANCELLED") return state === "refund_pending" ? "待退款" : "已取消";
    if (state === "after_sale") return STATE_LABEL.after_sale;
    if (completed) return "已完成";
    if (currentStep <= 1) {
      if (checkin.at) return "勘测中";
      if (order.status === "PENDING") return "待派勘测任务";
      return task.status === "doing" ? "待上门勘测" : "待接勘测任务";
    }
    if (state === "pay_first" && mobile.contractNo && mobile.contractSigned !== true) {
      return "待签约";
    }
    if (state === "design_confirm") {
      if (designFiles.length) return "待客户确认设计图";
      return order.status === "PENDING" ? "待上传设计图或派设计师" : "待上传设计图";
    }
    if (state === "material_confirm" && mobile.materialConfirmed === true) return "待二期付款";
    if (state === "construction" || state === "repairing") {
      if (order.status === "PENDING") return "待派施工任务";
      if (task.phase === "construction" && !asDoc(task.checkin).at) {
        return task.status === "doing" ? "待上门施工" : "待接施工任务";
      }
    }
    return STATE_LABEL[state] ?? steps[currentStep]?.title ?? ORDER_STATUS[order.status].label;
  })();

  const stepItems = steps.map((step, index) => ({
    title: step.title,
    status:
      order.status === "CANCELLED" && index === currentStep
        ? ("error" as const)
        : index < currentStep
          ? ("finish" as const)
          : index === currentStep
            ? ("process" as const)
            : ("wait" as const),
    description: <span style={{ fontSize: 12 }}>{step.detail}</span>,
  }));

  // ---------------- 费用明细 ----------------
  const visitFee = numberValue(repairQuote.visitFee);
  const laborFee = numberValue(repairQuote.laborFee);
  const auxFee = numberValue(repairQuote.auxFee);
  const mainMaterialFee = numberValue(
    repairQuote.mainMaterialFee ?? mobile.mainMaterialFee ?? mobile.materialFee,
  );
  const urgentFee = numberValue(repairQuote.urgentFee);
  const quoteGross = visitFee + laborFee + auxFee + mainMaterialFee + urgentFee;
  const discount = numberValue(mobile.discount);
  const approvedAdditionTotal = additions
    .filter((addition) => String(addition.status) === "approved")
    .reduce((sum, addition) => sum + numberValue(addition.amount), 0);

  // ---------------- 照片档案墙 ----------------
  const wall = asDoc(mobile.photoWall);
  const taskPhotos = asDoc(task.photos);
  const photoGroups = [
    {
      title: "预约现场 / 客户需求",
      images: uniqueImages(stringArray(wall.user), stringArray(mobile.photos)),
    },
    {
      title: "上门前 / 施工前",
      images: uniqueImages(
        stringArray(wall.before),
        stringArray(taskPhotos.before),
      ),
    },
    {
      title: "维修中 / 施工中",
      images: uniqueImages(
        stringArray(wall.during),
        stringArray(taskPhotos.during),
      ),
    },
    {
      title: "完工后",
      images: uniqueImages(
        stringArray(wall.after),
        stringArray(taskPhotos.after),
      ),
    },
    {
      title: "更换旧件",
      images: uniqueImages(stringArray(taskPhotos.oldPart)),
    },
  ];

  // ---------------- 流程日志 ----------------
  const logs = docArray(mobile.logs).map((log) => ({
    time: String(log.time ?? log.at ?? ""),
    text: readText(log.text),
    actor: readText(log.actor) || order.customerName,
  }));
  const taskHistory = [
    { data: surveyTask, phase: "survey", actor: readText(surveyTask.technicianName) || "技师" },
    { data: asDoc(task.designArchive), phase: "design", actor: "设计师" },
    {
      data: task,
      phase: String(task.phase ?? "survey"),
      actor: order.technicianName || readText(task.technicianName) ||
        (task.phase === "design" ? "设计师" : "技师"),
    },
  ];
  for (const { data, phase, actor } of taskHistory) {
    const history = docArray(data.logs);
    const checkinText = `${phase}_checkin`;
    for (const log of history) {
      const action = readText(log.text);
      logs.push({
        time: String(log.time ?? log.at ?? ""),
        text: action === "checkin" ? checkinText : action,
        actor: readText(log.actor) || actor,
      });
    }
    const checkedInAt = asDoc(data.checkin).at;
    if (typeof checkedInAt === "string" && !history.some((log) => readText(log.text) === "checkin")) {
      logs.push({ time: checkedInAt, text: checkinText, actor });
    }
  }
  if (!logs.some((log) => log.text === "submitted") && order.createdAt) {
    logs.push({
      time: order.createdAt,
      text: "submitted",
      actor: order.customerName,
    });
  }
  logs.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));

  const additionColumns: TableColumnsType<Doc> = [
    {
      title: "增项名称",
      dataIndex: "name",
      render: (value) => readText(value) || "-",
    },
    {
      title: "金额",
      dataIndex: "amount",
      width: 120,
      align: "right",
      render: (value) => formatCurrency(numberValue(value), 2),
    },
    {
      title: "原因说明",
      dataIndex: "reason",
      ellipsis: true,
      render: (value) => readText(value) || "-",
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (value) => {
        const config = ADDITION_STATUS[String(value)] ?? {
          label: String(value || "-"),
          color: "default",
        };
        return (
          <Tag bordered={false} color={config.color}>
            {config.label}
          </Tag>
        );
      },
    },
    {
      title: "发起时间",
      dataIndex: "createdAt",
      width: 150,
      render: (value) => dateText(value),
    },
  ];

  const statusInfo =
    ORDER_STATUS[order.status as OrderStatus] ?? ORDER_STATUS.PROCESSING;

  return (
    <Drawer
      title={
        <Space wrap>
          <span>订单详情 · {order.orderNo}</span>
          <Tag color={statusInfo.color}>{statusInfo.label}</Tag>
          <Tag bordered={false} color="blue">
            {isRenovation ? "局改（11 节点）" : "维修（7 节点）"}
          </Tag>
        </Space>
      }
      width="min(1400px, 100vw)"
      open
      onClose={onClose}
      destroyOnHidden
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        {docArray(materials.items).length ? (
          <Card
            size="small"
            title="材料清单"
            extra={<Tag color={materials.status === 'confirmed' ? 'green' : 'gold'}>
              {materials.status === 'confirmed' ? '客户已确认' : '待客户确认'}
            </Tag>}
          >
            <Space direction="vertical">
              {docArray(materials.items).map((item) => (
                <Text key={String(item.id)}>
                  {[String(item.name) + ' × ' + String(item.quantity) + ' ' + String(item.unit),
                    item.brand, item.model, item.supplier].filter(Boolean).map(String).join(' · ')}
                </Text>
              ))}
            </Space>
          </Card>
        ) : null}
        {onReviewed ? <OrderRefundReview order={order} onReviewed={onReviewed} /> : null}
        {order.status === "CANCELLED" && !mobile.refundRequest && (
          <Alert
            type="warning"
            showIcon
            message="订单已取消"
            description={
              payments.length
                ? `已产生 ${payments.length} 笔支付记录，请财务核对待退款金额。`
                : "客户已取消订单，未产生支付记录。"
            }
          />
        )}
        {Object.keys(afterSale).length > 0 && (
          <Alert
            type="error"
            showIcon
            message={`售后处理中 · ${String(afterSale.status ?? "OPEN")}`}
            description={`原因：${readText(afterSale.reason) || "-"}；申请时间：${dateText(afterSale.requestedAt)}`}
          />
        )}

        {/* 流程节点 */}
        <Card
          size="small"
          title={
            isRenovation ? "局改流程节点（11 个）" : "维修流程节点（7 个）"
          }
          extra={<Text type="secondary">{statusLabel}</Text>}
        >
          <div style={{ overflowX: "auto" }}>
            <Steps
              responsive={false}
              labelPlacement="vertical"
              size="small"
              current={currentStep}
              style={{ minWidth: steps.length * 100 }}
              items={stepItems}
            />
          </div>
        </Card>

        <Row gutter={[16, 16]} align="top">
          <Col xs={24} lg={14} xl={15}>
            <Space direction="vertical" size={16} style={{ display: "flex" }}>
              {/* 服务与合同信息 */}
              <Card size="small" title="服务与合同信息">
                <Descriptions
                  column={{ xs: 1, sm: 2 }}
                  size="small"
                  bordered
                  labelStyle={{ width: 110 }}
                >
                  <Descriptions.Item label="客户">
                    {order.customerName}
                  </Descriptions.Item>
                  <Descriptions.Item label="联系电话">
                    {order.phone}
                  </Descriptions.Item>
                  <Descriptions.Item label="服务地址" span={2}>
                    {order.address}
                  </Descriptions.Item>
                  <Descriptions.Item label="服务项目">
                    {order.serviceName}（{category?.label ?? order.category}）
                  </Descriptions.Item>
                  <Descriptions.Item label="订单类型">
                    {isRenovation ? "局改" : "维修"}
                  </Descriptions.Item>
                  <Descriptions.Item label="服务师傅">
                    {order.technicianName ?? "未派单"}
                  </Descriptions.Item>
                  <Descriptions.Item label="服务城市">
                    {order.city}
                  </Descriptions.Item>
                  <Descriptions.Item label="技能要求">
                    {order.requiredSkills?.length ? (
                      <Space size={4} wrap>
                        {order.requiredSkills.map((skill) => (
                          <Tag key={skill} bordered={false} color="blue">
                            {skill}
                          </Tag>
                        ))}
                      </Space>
                    ) : (
                      "-"
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="预约时间">
                    {dateText(order.scheduledAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="下单时间">
                    {dateText(order.createdAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="更新时间">
                    {dateText(order.updatedAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="质保截止">
                    {dateText(mobile.warrantyUntil, false)}
                  </Descriptions.Item>
                  <Descriptions.Item label="客户备注" span={2}>
                    {String(mobile.notes ?? "") || "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同号">
                    {readText(mobile.contractNo) || "未生成"}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同状态">
                    {mobile.contractSigned
                      ? "已签署"
                      : mobile.contractNo
                        ? "待签署"
                        : "未生成"}
                  </Descriptions.Item>
                  <Descriptions.Item label="签署时间">
                    {dateText(mobile.contractSignedAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同金额">
                    {formatCurrency(order.amount, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="电子工单">
                    {readText(worksheet.no) || "未生成"}
                  </Descriptions.Item>
                  <Descriptions.Item label="设计文件">
                    <Space direction="vertical">
                      {designFiles.length ? (
                        <Image.PreviewGroup>
                          {designFiles.map((url) => <Image key={url} src={url} width={56} />)}
                        </Image.PreviewGroup>
                      ) : "-"}
                      {canUploadDesign && order.status === "PENDING" && !order.technicianName &&
                      task.phase === "design" && mobile.contractSigned === true &&
                      mobile.designConfirmed !== true ? (
                        <DesignUpload orderId={order.id} onUploaded={onReviewed} />
                      ) : null}
                    </Space>
                  </Descriptions.Item>
                  <Descriptions.Item label="检测结果" span={2}>
                    {readText(detection.result) || "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label="检测项目" span={2}>
                    {stringArray(detection.items).length
                      ? stringArray(detection.items).join("、")
                      : "-"}
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card size="small" title="报价与费用明细">
                <Descriptions
                  column={1}
                  size="small"
                  bordered
                  labelStyle={{ width: 130 }}
                >
                  <Descriptions.Item label="上门费">
                    {formatCurrency(visitFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="手工费">
                    {formatCurrency(laborFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="辅材费">
                    {formatCurrency(auxFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="主材费">
                    {formatCurrency(mainMaterialFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="紧急费">
                    {formatCurrency(urgentFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="报价合计">
                    <Text strong>
                      {formatCurrency(quoteGross || order.amount, 2)}
                    </Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="优惠金额">
                    <Text type="danger">- {formatCurrency(discount, 2)}</Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="增项合计">
                    {formatCurrency(approvedAdditionTotal, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label="应收合计">
                    <Text strong style={{ color: "#cf1322" }}>
                      {formatCurrency(order.amount, 2)}
                    </Text>
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card size="small" title="付款记录">
                {payments.length ? (
                  <Space
                    direction="vertical"
                    size={8}
                    style={{ width: "100%" }}
                  >
                    {payments.map((payment, index) => (
                      <div
                        key={`${String(payment.id ?? index)}-${index}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <Space size={6}>
                          <Text>{readText(payment.name) || "服务费用"}</Text>
                          <PaymentTag status={payment.status} />
                        </Space>
                        <Text strong>
                          {formatCurrency(numberValue(payment.amount), 2)}
                        </Text>
                      </div>
                    ))}
                    <Divider style={{ margin: "4px 0" }} />
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <Text type="secondary">已收金额</Text>
                      <Text strong style={{ color: "#389e0d" }}>
                        {formatCurrency(
                          paidPayments.reduce(
                            (sum, payment) => sum + numberValue(payment.amount),
                            0,
                          ),
                          2,
                        )}
                      </Text>
                    </div>
                  </Space>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="暂无付款记录"
                  />
                )}
              </Card>

              {/* 照片档案墙 */}
              <Card size="small" title="照片档案">
                <Row gutter={[16, 16]}>
                  {photoGroups.map((group) => (
                    <Col xs={24} md={12} xl={8} key={group.title}>
                      <PhotoGroup title={group.title} images={group.images} />
                    </Col>
                  ))}
                </Row>
              </Card>

              {/* 增项记录 */}
              <Card
                size="small"
                title={`增项记录${additions.length ? `（${additions.length}）` : ""}`}
              >
                <Table<Doc>
                  rowKey={(record, index) => String(record.id ?? index)}
                  size="small"
                  columns={additionColumns}
                  dataSource={additions}
                  pagination={false}
                  scroll={{ x: 560 }}
                  locale={{ emptyText: "暂无增项" }}
                />
              </Card>
            </Space>
          </Col>
          <Col xs={24} lg={10} xl={9}>
            {/* 流程日志 */}
            <Card size="small" title="订单流转轨迹">
              {logs.length ? (
                <Timeline
                  items={logs.map((log, index) => ({
                    key: `${log.time}-${index}`,
                    color: "blue",
                    children: (
                      <Space
                        direction="vertical"
                        size={4}
                        style={{ width: "100%" }}
                      >
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dateText(log.time)}
                        </Text>
                        <div
                          style={{
                            background: "#f6f8fb",
                            borderRadius: 8,
                            padding: "10px 12px",
                          }}
                        >
                          {log.actor ? (
                            <div>
                              <Text strong>{log.actor}</Text>
                            </div>
                          ) : null}
                          <Text style={{ overflowWrap: "anywhere" }}>
                            {ACTION_LABEL[log.text] ?? log.text}
                          </Text>
                        </div>
                      </Space>
                    ),
                  }))}
                />
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="暂无流转记录"
                />
              )}
            </Card>
          </Col>
        </Row>
      </Space>
    </Drawer>
  );
}
