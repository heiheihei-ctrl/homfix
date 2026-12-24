import { cancelledRepairStep, firstPaymentReceived } from './cancelled-repair-step';
import { translate } from '@/i18n';
import { afterSaleOutcome } from '@/pages/common/AfterSaleDialog';
import { canDispatchConstruction, constructionTeam } from './construction';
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
import { OrderUnableReview } from "./OrderUnableReview";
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
        reader.onerror = () => reject(new Error(translate('读取图片失败')));
        reader.readAsDataURL(file);
      });
      return request<Order>({ url: `/orders/${orderId}/design`, method: "PATCH", data: { dataUrl } });
    },
    onSuccess: (order) => {
      onUploaded?.(order);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void message.success(translate('设计图已上传，等待客户确认'));
    },
  });

  return (
    <Upload
      accept="image/png,image/jpeg,image/webp"
      showUploadList={false}
      beforeUpload={(file) => {
        if (file.size > 3 * 1024 * 1024) {
          void message.error(translate('单张设计图不能超过 3 MB'));
        } else {
          upload.mutate(file);
        }
        return false;
      }}
    >
      <Button loading={upload.isPending}>{translate('上传设计图')}</Button>
    </Upload>
  );
}

type Doc = Record<string, unknown>;

interface Props {
  order: Order | null;
  loading?: boolean;
  onClose: () => void;
  onReviewed?: (updated: Order) => void;
  canUploadDesign?: boolean;
  onDispatchConstruction?: (order: Order) => void;
}

/** 流程动作代码 -> 中文，用于流程日志 */
const ACTION_LABEL: Record<string, string> = {
  submitted: translate('客户下单'),
  cancel: translate('客户取消订单'),
  reschedule: translate('客户改约时间'),
  approve_quote: translate('客户确认报价'),
  decline_repair: translate('客户拒绝维修'),
  sign_contract: translate('客户签署合同'),
  accept_work: translate('客户验收通过'),
  reject_work: translate('客户验收未通过，原技师返工'),
  work_rejected: translate('客户验收未通过，原技师返工'),
  confirm_design: translate('客户确认设计图'),
  confirm_material: translate('客户完成材料验收'),
  approve_addition: translate('客户确认增项'),
  reject_addition: translate('客户拒绝增项'),
  request_after_sale: translate('客户申请售后'),
  schedule_after_sale: translate('客户预约返工上门'),
  cancel_after_sale: translate('客户取消售后'),
  resolve_after_sale: translate('客户确认售后已解决'),
  pay: translate('客户完成支付'),
  checkin: translate('技师到场打卡'),
  survey_checkin: translate('技师上门勘测'),
  design_checkin: translate('设计师到场打卡'),
  construction_checkin: translate('技师上门施工'),
  "submit-survey-quote": translate('提交勘测方案、费用和材料'),
  verify: translate('师傅完成三重核验'),
  detect: translate('师傅提交标准检测'),
  quote: translate('师傅提交报价'),
  complete: translate('师傅提交完工'),
  log: translate('师傅提交施工日志'),
  addition: translate('师傅发起增项'),
  unable: translate('师傅上报无法维修'),
  design: translate('设计师上传设计图'),
  survey: translate('提交勘测报告'),
  "main-material": translate('确认主材型号'),
  confirm_selected_materials: translate('客户确认材料清单'),
  quote_auto_confirmed: translate('系统已自动确认报价'),
  payment_received: translate('付款已完成'),
  unable_approved: translate('无法维修审核通过'),
  unable_rejected: translate('无法维修审核未通过'),
  cancel_after_accept: translate('技师取消接单'),
  auto_dispatched: translate('系统自动派单'),
  rework_scheduled: translate('已预约返工上门'),
  accept: translate('接单'),
  reject: translate('拒单'),
  start: translate('开始作业'),
};

const FAILED_ACTIONS = new Set(['reject_work', 'work_rejected', 'reject_addition', 'decline_repair',
  'cancel', 'cancel_after_sale', 'cancel_after_accept', 'reject', 'unable_rejected', '拒绝退款申请', '取消订单']);
const SUCCESS_ACTIONS = new Set(['accept_work', 'approve_quote', 'quote_auto_confirmed', 'approve_addition',
  'sign_contract', 'accept', 'pay', 'payment_received', 'confirm_design', 'confirm_material',
  'confirm_selected_materials', 'resolve_after_sale', '通过退款审核']);
const WARNING_ACTIONS = new Set(['unable', 'unable_approved', 'request_after_sale', 'schedule_after_sale']);

function logColor(action: string, type: string) {
  if (FAILED_ACTIONS.has(action) || type === 'error') return 'red';
  if (SUCCESS_ACTIONS.has(action) || type === 'success') return 'green';
  if (WARNING_ACTIONS.has(action) || type === 'warning') return 'orange';
  return 'blue';
}

function logLabel(action: string, display: string) {
  if (action === 'payment_received' && /^Payment received \([^)]+\)$/.test(display)) return display;
  if (Object.prototype.hasOwnProperty.call(ACTION_LABEL, action)) return ACTION_LABEL[action];
  return display && !/^[a-z][a-z0-9_-]*$/i.test(display) ? display : translate('订单进度已更新');
}

const STATE_LABEL: Record<string, string> = {
  repair_quote: translate('待确认方案与材料'),
  pay_first: translate('待支付首付款'),
  material_confirm: translate('待材料验收'),
  construction: translate('施工中'),
  repairing: translate('维修中'),
  rectification: translate('整改中'),
  repair_acceptance: translate('待客户验收'),
  acceptance: translate('待客户验收'),
  completed: translate('已完成'),
  refund_pending: translate('待退款'),
  after_sale: translate('售后处理中'),
};

const PAYMENT_STATUS: Record<string, { label: string; color: string }> = {
  scheduled: { label: translate('待到付款节点'), color: "default" },
  skipped: { label: translate('无需支付'), color: "default" },
  paid: { label: translate('已支付'), color: "success" },
  pending: { label: translate('待支付'), color: "warning" },
  refunded: { label: translate('已退款'), color: "error" },
  frozen: { label: translate('冻结中'), color: "default" },
  released: { label: translate('已释放'), color: "success" },
};

const ADDITION_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: translate('待确认'), color: "warning" },
  approved: { label: translate('已确认'), color: "success" },
  rejected: { label: translate('已拒绝'), color: "error" },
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
    label: String(status || translate('未知')),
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
        <Tag bordered={false}>{images.length} {translate('张')}</Tag>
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
          {translate('暂无照片')}
        </Text>
      )}
    </div>
  );
}

export default function OrderDetailDrawer({
  order,
  loading,
  onClose,
  onReviewed,
  canUploadDesign,
  onDispatchConstruction,
}: Props): JSX.Element {
  if (!order) {
    return <Drawer open={false} onClose={onClose} />;
  }

  const mobile = asDoc(order.mobileData);
  const task = asDoc(order.taskData);
  const orderLogs = docArray(mobile.logs);
  const rejection = docArray(mobile.acceptanceRejections)[0];
  const acceptanceDecisions = orderLogs
    .map((log) => ({ action: String(log.code ?? readText(log.text)), at: Date.parse(String(log.time ?? log.at)) }))
    .filter(({ action }) => ['accept_work', 'reject_work', 'work_rejected'].includes(action))
    .sort((a, b) => b.at - a.at);
  const lastAcceptanceDecision = acceptanceDecisions[0]?.action;
  const hasRejectedAcceptance = Boolean(rejection) || acceptanceDecisions.some(({ action }) => action !== 'accept_work');
  const materials = asDoc(mobile.materialSelection);
  const quote = asDoc(task.quote);
  const repairQuote = { ...asDoc(mobile.repairQuote), ...quote };
  const payments = docArray(mobile.payments);
  const quotePreview = order.quotePreview;
  const paidPayments = payments.filter(
    (payment) => String(payment.status) === "paid",
  );
  const pendingPaymentCount = payments.filter(
    (payment) => payment.status === "pending" && Number(payment.amount) > 0,
  ).length;
  const additions = docArray(mobile.additions).length
    ? docArray(mobile.additions)
    : docArray(task.additions);
  const storedState = String(
    mobile.state ??
      (order.status === "COMPLETED" ? "completed" : "repair_dispatched"),
  );
  const state = hasRejectedAcceptance && lastAcceptanceDecision !== 'accept_work' &&
    !mobile.acceptedAt && ['construction', 'repairing'].includes(storedState)
    ? 'rectification' : storedState;
  const isRenovation = String(mobile.type ?? "") === "renovation";
  const team = constructionTeam(order);
  const activeTeam = team.filter((member) => member.status !== 'rejected');
  const finishedTasks = activeTeam.filter((member) => member.status === 'waiting_confirm' || member.status === 'done').length;
  const activeTasks = activeTeam.length;
  const designFiles = stringArray(mobile.designFiles ?? task.designFiles);
  const survey = asDoc(task.surveyResult);
  const detection = asDoc(task.detection);
  const surveyTask = asDoc(task.surveyArchive);
  const checkin = asDoc(surveyTask.checkin ?? task.checkin);
  const worksheet = asDoc(task.worksheet);
  const afterSale = asDoc(mobile.afterSale);
  const afterSaleClosed = ['RESOLVED', 'CLOSED', 'DONE'].includes(String(afterSale.status));
  const afterSaleCancelled = afterSale.status === 'CANCELLED';
  const category = SERVICE_CATEGORY[order.category];

  // ---------------- 流程节点 ----------------
  const awaitingAcceptance = state === 'acceptance' || state === 'repair_acceptance';
  const rectifying = state === 'rectification';
  const paidFirst = firstPaymentReceived(payments);
  const stateRank = (() => {
    if (!isRenovation && (order.status === "CANCELLED" || state === "refund_pending")) {
      return cancelledRepairStep({
        paidFirst,
        confirmed: repairQuote.status === "confirmed" || Boolean(mobile.repairConfirmedAt || mobile.quoteAmount),
        submitted: Boolean(task.surveyReportSubmitted || surveyTask.surveyReportSubmitted || repairQuote.submittedAt),
        construction: task.phase === "construction",
        finished: Boolean(mobile.acceptedAt || (task.phase === "construction" && task.completedAt)),
        rectification: hasRejectedAcceptance && !mobile.acceptedAt,
      });
    }
    if (isRenovation) {
      if (state === "repair_dispatched") return 0;
      if (state === "repair_quote") return 2;
      if (state === "pay_first")
        return mobile.contractNo && mobile.contractSigned !== true ? 3 : 5;
      if (state === "design_confirm") return 4;
      if (state === "material_confirm") return mobile.materialConfirmed === true ? 7 : 6;
      if (state === "construction" || state === "repairing") return 8;
      if (rectifying) return 10;
      if (awaitingAcceptance) return 9;
      if (state === "completed" || state === "after_sale") return 10;
      return 0;
    }
    if (state === "repair_dispatched") return 0;
    if (state === "repair_quote") return 2;
    if (state === "pay_first") return 3;
    if (state === "repairing" || state === "construction") return 4;
    if (rectifying) return 6;
    if (awaitingAcceptance) return 5;
    if (state === "completed" || state === "after_sale") return 6;
    return 0;
  })();

  const firstPayment = payments.find((payment) => payment.id === "first");
  const materialPayment = payments.find((payment) => payment.id === "material");
  const finalPayment = payments.find((payment) => payment.id === "final");
  const finalSettled = !finalPayment || ["paid", "skipped"].includes(String(finalPayment.status));
  const inConstruction = ["construction", "repairing", "acceptance", "repair_acceptance", "rectification"].includes(state);
  const acceptanceFailed = rectifying && order.status !== "CANCELLED" && lastAcceptanceDecision !== 'accept_work';
  const surveySubmitted = state === "repair_quote" || stateRank >= 2;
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
  const workDone = stateRank >= (isRenovation ? 9 : 5);
  const acceptanceDone =
    order.status === "COMPLETED" ||
    Boolean(mobile.acceptedAt);
  const completed = !acceptanceFailed && finalSettled &&
    (state === "completed" || (order.status === "COMPLETED" && !inConstruction));
  const showingConstruction = !completed && order.status !== "CANCELLED" &&
    ((inConstruction && !awaitingAcceptance && !rectifying) || state === "completed");

  const renovationSteps = [
    {
      title: translate('已预约'),
      done: true,
      detail: translate('预约 {0} · 下单 {1}', [dateText(order.scheduledAt), dateText(order.createdAt)]),
    },
    {
      title: translate('勘测'),
      done: surveySubmitted,
      detail: Object.keys(survey).length
        ? translate('诊断：{0}；预估 {1}', [readText(survey.diagnosis), formatCurrency(numberValue(survey.estimatedPrice), 2)])
        : checkin.at
          ? translate('到场打卡 {0}{1}', [dateText(checkin.at), surveySubmitted ? "" : "，等待提交勘测方案、费用和材料"])
          : translate('等待师傅上门勘测'),
    },
    {
      title: translate('确认方案与材料'),
      done: quoteDone,
      detail: Object.keys(quote).length
        ? translate('报价合计 {0}；状态：{1}', [formatCurrency(numberValue(quote.total) || numberValue(mobile.quoteAmount), 2), String(quote.status ?? "-")])
        : translate('等待提交方案与报价'),
    },
    {
      title: translate('签约'),
      done: contractDone,
      detail: mobile.contractNo
        ? translate('合同号 {0}；{1}', [String(mobile.contractNo), mobile.contractSigned ? `已签署 ${dateText(mobile.contractSignedAt)}` : "待客户签署"])
        : translate('等待确认方案后生成合同'),
    },
    {
      title: translate('确认设计图'),
      done: designDone,
      detail: designFiles.length
        ? translate('设计文件 {0} 份{1}', [designFiles.length, mobile.designConfirmed ? "，客户已确认" : "，待客户确认"])
        : mobile.designConfirmed
          ? translate('客户已确认设计图')
          : translate('等待上传/确认设计图'),
    },
    {
      title: translate('付首付款'),
      done:
        paidFirst ||
        (firstPayment?.status === "skipped" && !numberValue(firstPayment.amount)) ||
        stateRank > (isRenovation ? 5 : 3),
      detail:
        (firstPayment?.status === "skipped" && !numberValue(firstPayment.amount))
          ? translate('首付款为 RM 0.00，无需支付')
          : paidFirst
            ? translate('已收 {0}', [formatCurrency(
                firstPayment
                  ? numberValue(firstPayment.amount)
                  : paidPayments.reduce(
                      (sum, payment) => sum + numberValue(payment.amount),
                      0,
                    ),
                2,
              )])
            : translate('待客户支付首付款'),
    },
    {
      title: translate('材料验收'),
      done: materialDone,
      detail: task.mainMaterial
        ? translate('主材型号：{0}{1}', [String(task.mainMaterial), mobile.materialConfirmed ? "，客户已验收" : "，待客户验收"])
        : mobile.materialConfirmed
          ? translate('客户已完成材料验收')
          : translate('等待主材到场并验收'),
    },
    {
      title: translate('二期付款'),
      done: secondPaid,
      detail:
        materialPayment?.status === "skipped"
          ? translate('二期材料款无需支付')
          : secondPaid
            ? translate('二期款项已收')
            : translate('等待二期付款'),
    },
    {
      title: translate('施工'),
      done: workDone,
      detail: order.status === 'CANCELLED' && !isRenovation && stateRank === 4
        ? STATE_LABEL[state] ?? translate('已取消')
        : order.status === 'PENDING' && state === 'construction'
        ? translate('待派施工任务')
        : activeTasks > 0
          ? translate('已完工 {0}/{1} 人', [finishedTasks, activeTasks])
          : task.status
        ? translate('工单状态：{0}；现场照片 {1} 张', [String(task.status), uniqueImages(stringArray(asDoc(task.photos).during)).length])
        : translate('等待进场施工'),
    },
    {
      title: translate('验收尾款'),
      done: acceptanceDone && finalSettled,
      detail:
        acceptanceFailed
          ? translate('验收不通过')
          : finalPayment && !finalSettled && acceptanceDone
            ? translate('待付尾款 {0}', [formatCurrency(numberValue(finalPayment.amount), 2)])
            : mobile.acceptedAt
              ? translate('客户验收 {0}，尾款已结清', [dateText(mobile.acceptedAt)])
              : state === "acceptance" || state === "repair_acceptance"
                ? translate('师傅已完工，等待客户验收')
                : translate('等待完工验收与尾款'),
    },
    {
      title: translate('已完成'),
      done: completed,
      detail: mobile.warrantyUntil
        ? translate('质保至 {0}', [dateText(mobile.warrantyUntil, false)])
        : completed
          ? translate('订单已完成')
          : translate('待完成'),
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

  const baseSteps = isRenovation ? renovationSteps : repairSteps;
  const acceptanceStep = baseSteps.length - 2;
  const acceptance = baseSteps[acceptanceStep];
  const steps = hasRejectedAcceptance ? [
    ...baseSteps.slice(0, acceptanceStep),
    { title: translate('首次验收'), detail: translate('验收不通过'), done: true },
    {
      title: translate('整改'),
      detail: rectifying ? translate('整改中') : translate('整改已完成'),
      done: !rectifying,
    },
    { ...acceptance, title: translate('重新验收'),
      detail: rectifying ? translate('等待完工验收与尾款') : acceptance.detail },
    ...baseSteps.slice(acceptanceStep + 1),
  ] : baseSteps;
  const currentIndex = steps.findIndex((step) => !step.done);
  const currentStep =
    completed || state === "after_sale"
      ? steps.length
      : stateRank > 0
        ? Math.min(awaitingAcceptance && hasRejectedAcceptance ? acceptanceStep + 2 : stateRank, steps.length - 2)
        : Math.max(0, currentIndex);
  const statusLabel = (() => {
    if (order.status === "CANCELLED") return state === "refund_pending" ? translate('待退款') : translate('已取消');
    if (state === "after_sale") return STATE_LABEL.after_sale;
    if (completed) return translate('已完成');
    if (showingConstruction) return translate('施工中');
    if (currentStep <= 1) {
      if (checkin.at) return translate('勘测中');
      if (order.status === "PENDING") return translate('待派勘测任务');
      return task.status === "doing" ? translate('待上门勘测') : translate('待接勘测任务');
    }
    if (isRenovation && state === "pay_first" && mobile.contractNo && mobile.contractSigned !== true) {
      return translate('待签约');
    }
    if (state === "design_confirm") {
      if (designFiles.length) return translate('待客户确认设计图');
      return order.status === "PENDING" ? translate('待上传设计图或派设计师') : translate('待上传设计图');
    }
    if (state === "material_confirm" && mobile.materialConfirmed === true) return translate('待二期付款');
    return STATE_LABEL[state] ?? steps[currentStep]?.title ?? ORDER_STATUS[order.status].label;
  })();

  const stepItems = steps.map((step, index) => ({
    title: step.title,
    status:
      (hasRejectedAcceptance && index === acceptanceStep) ||
      (order.status === "CANCELLED" && index === currentStep)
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
  const discount = quotePreview?.discount ?? numberValue(mobile.discount);
  const displayedPayments = quotePreview?.payments ?? payments;
  const visitFeeWaived = Boolean(quotePreview || mobile.repairConfirmedAt) || repairQuote.status === "confirmed";
  const approvedAdditionTotal = additions
    .filter((addition) => String(addition.status) === "approved")
    .reduce((sum, addition) => sum + numberValue(addition.amount), 0);

  // ---------------- 照片档案墙 ----------------
  const wall = asDoc(mobile.photoWall);
  const taskPhotos = asDoc(task.photos);
  const teamLogs = Object.values(asDoc(task.constructionAssignments)).flatMap((entry) => {
    const assignment = asDoc(entry);
    return docArray(assignment.repairLogs).map((log): Doc => ({
      ...log,
      technicianName: assignment.assigneeName,
    }));
  });
  const repairLogs = teamLogs.length ? teamLogs : docArray(task.repairLogs);
  const photoGroups = [
    {
      title: translate('预约现场 / 客户需求'),
      images: uniqueImages(stringArray(wall.user), stringArray(mobile.photos)),
    },
    {
      title: translate('上门前 / 施工前'),
      images: uniqueImages(
        stringArray(wall.before),
        stringArray(taskPhotos.before),
      ),
    },
    {
      title: translate('维修中 / 施工中'),
      images: uniqueImages(
        stringArray(wall.during),
        stringArray(taskPhotos.during),
        repairLogs.flatMap((log) => uniqueImages(stringArray(log.beforePhotos), stringArray(log.afterPhotos))),
      ),
    },
    {
      title: translate('完工后'),
      images: uniqueImages(
        stringArray(wall.after),
        stringArray(taskPhotos.after),
      ),
    },
    {
      title: translate('更换旧件'),
      images: uniqueImages(stringArray(taskPhotos.oldPart)),
    },
  ];

  // ---------------- 流程日志 ----------------
  const logs = orderLogs.map((log) => ({
    time: String(log.time ?? log.at ?? ""),
    text: readText(log.text),
    action: String(log.code ?? (readText(log.text).startsWith('Payment received (') ? 'payment_received' : readText(log.text))),
    type: String(log.type ?? ''),
    actor: readText(log.actor) || order.customerName,
  }));
  const taskHistory = [
    { data: surveyTask, phase: "survey", actor: readText(surveyTask.technicianName) || translate('技师') },
    { data: asDoc(task.designArchive), phase: "design", actor: translate('设计师') },
    {
      data: task,
      phase: String(task.phase ?? "survey"),
      actor: order.technicianName || readText(task.technicianName) ||
        (task.phase === "design" ? translate('设计师') : translate('技师')),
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
        action: action === "checkin" ? checkinText : action,
        type: String(log.type ?? ''),
        actor: readText(log.actor) || actor,
      });
    }
    const checkedInAt = asDoc(data.checkin).at;
    if (typeof checkedInAt === "string" && !history.some((log) => readText(log.text) === "checkin")) {
      logs.push({ time: checkedInAt, text: checkinText, action: checkinText, type: '', actor });
    }
  }
  if (!logs.some((log) => log.text === "submitted") && order.createdAt) {
    logs.push({
      time: order.createdAt,
      text: "submitted",
      action: "submitted",
      type: '',
      actor: order.customerName,
    });
  }
  logs.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));

  const additionColumns: TableColumnsType<Doc> = [
    {
      title: translate('增项名称'),
      dataIndex: "name",
      render: (value) => readText(value) || "-",
    },
    {
      title: translate('金额'),
      dataIndex: "amount",
      width: 120,
      align: "right",
      render: (value) => formatCurrency(numberValue(value), 2),
    },
    {
      title: translate('原因说明'),
      dataIndex: "reason",
      ellipsis: true,
      render: (value) => readText(value) || "-",
    },
    {
      title: translate('状态'),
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
      title: translate('发起时间'),
      dataIndex: "createdAt",
      width: 150,
      render: (value) => dateText(value),
    },
  ];

  const statusInfo =
    ORDER_STATUS[completed ? "COMPLETED" : order.status as OrderStatus] ?? ORDER_STATUS.PROCESSING;
  const dispatchAction = onDispatchConstruction && canDispatchConstruction(order) ? (
    <Button type="primary" onClick={() => onDispatchConstruction(order)}>
      {translate('派施工任务')}
    </Button>
  ) : null;

  return (
    <Drawer
      title={
        <Space wrap>
          <span>{translate('订单详情 ·')} {order.orderNo}</span>
          <Tag color={showingConstruction ? "processing" : statusInfo.color}>
            {showingConstruction || rectifying || awaitingAcceptance ? statusLabel : statusInfo.label}
          </Tag>
          <Tag bordered={false} color="blue">
            {isRenovation ? translate('局改（11 节点）') : translate('维修（7 节点）')}
          </Tag>
        </Space>
      }
      extra={dispatchAction}
      width="min(1400px, 100vw)"
      open
      loading={loading}
      onClose={onClose}
      destroyOnHidden
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        {rejection ? (
          <Card size="small" title={translate('验收不通过记录')}>
            <p>{dateText(rejection.submittedAt as string)} · {translate({
              unresolved: '故障未解决／仍漏水',
              material: '配件品牌／型号不符',
              cleanup: '现场未清理',
              damage: '安装工艺差／有损坏',
              other: '其他问题',
            }[String(rejection.type)] ?? '其他问题')}</p>
            <p style={{ whiteSpace: 'pre-wrap' }}>{String(rejection.reason ?? '')}</p>
            <Image.PreviewGroup>
              {stringArray(rejection.photos).map((url) => <Image key={url} src={url} width={80} />)}
            </Image.PreviewGroup>
          </Card>
        ) : null}
        {docArray(materials.items).length ? (
          <Card
            size="small"
            title={translate('材料清单')}
            extra={<Tag color={materials.status === 'confirmed' ? 'green' : 'gold'}>
              {materials.status === 'confirmed' ? translate('客户已确认') : translate('待客户确认')}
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
        <OrderUnableReview order={order} onReviewed={onReviewed} />
        {order.status === "CANCELLED" && !mobile.refundRequest && (
          <Alert
            type="warning"
            showIcon
            message={translate('订单已取消')}
            description={
              [
                pendingPaymentCount
                  ? translate('有 {0} 笔待支付订单。', [pendingPaymentCount])
                  : '',
                paidPayments.length
                  ? translate('已产生 {0} 笔支付记录，请财务核对待退款金额。', [paidPayments.length])
                  : '',
              ].filter(Boolean).join(' ') || translate('客户已取消订单，未产生支付记录。')
            }
          />
        )}
        {Object.keys(afterSale).length > 0 && (
          <Alert
            type={afterSaleClosed ? 'success' : afterSaleCancelled ? 'info' : 'error'}
            showIcon
            message={[
              afterSaleClosed ? translate('已解决') : afterSaleCancelled ? translate('已取消') : translate('售后处理中'),
              afterSale.decision && afterSaleOutcome(afterSale),
            ].filter(Boolean).join(' · ')}
            description={(
              <Space direction="vertical" size={2}>
                <span>{translate('原因：{0}；申请时间：{1}', [readText(afterSale.reason) || "-", dateText(afterSale.requestedAt)])}</span>
                {afterSale.decision === 'DECLINE' && <span>{translate('不予处理原因')} · {readText(afterSale.decisionReason)}</span>}
                {afterSale.decision === 'REWORK' && <span>{[
                  readText(afterSale.technicianName),
                  afterSale.appointmentAt && dateText(afterSale.appointmentAt),
                ].filter(Boolean).join(' · ')}</span>}
                {afterSale.decision === 'COMPENSATE' && <span>{translate('赔偿金额')} · {formatCurrency(numberValue(afterSale.amount), 2)}</span>}
              </Space>
            )}
          />
        )}

        {/* 流程节点 */}
        <Card
          size="small"
          title={
            isRenovation ? translate('局改流程节点（11 个）') : translate('维修流程节点（7 个）')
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

        {isRenovation && (team.length > 0 || dispatchAction) && (
          <Card size="small" title={translate('施工任务')}>
            <Space wrap>
              {team.map((member) => (
                <Tag key={member.assigneeId}>
                  {member.assigneeName} · {translate(
                    member.status === 'rejected' ? '已拒单' :
                      member.status === 'todo' ? '待接单' :
                        member.status === 'waiting_confirm' || member.status === 'done' ? '已完工' : '施工中',
                  )}
                </Tag>
              ))}
              {!team.length && <Text type="secondary">{translate('待派施工任务')}</Text>}
            </Space>
          </Card>
        )}

        <Row gutter={[16, 16]} align="top">
          <Col xs={24} lg={14} xl={15}>
            <Space direction="vertical" size={16} style={{ display: "flex" }}>
              <Card size="small" title={isRenovation ? translate('服务与合同信息') : translate('服务信息')}>
                <Descriptions
                  column={{ xs: 1, sm: 2 }}
                  size="small"
                  bordered
                  labelStyle={{ width: 110 }}
                >
                  <Descriptions.Item label={translate('客户')}>
                    {order.customerName}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('联系电话')}>
                    {order.phone}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('服务地址')} span={2}>
                    {order.address}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('服务项目')}>
                    {order.serviceName}（{category?.label ?? order.category}）
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('订单类型')}>
                    {isRenovation ? translate('局改') : translate('维修')}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('服务师傅')}>
                    {team.filter(member => member.status !== 'rejected').map(member => member.assigneeName).join('、') ||
                      order.technicianName || translate('未派单')}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('服务城市')}>
                    {order.city}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('技能要求')}>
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
                  <Descriptions.Item label={translate('预约时间')}>
                    {dateText(order.scheduledAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('下单时间')}>
                    {dateText(order.createdAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('更新时间')}>
                    {dateText(order.updatedAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('质保截止')}>
                    {dateText(mobile.warrantyUntil, false)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('客户备注')} span={2}>
                    {String(mobile.notes ?? "") || "-"}
                  </Descriptions.Item>
                  {isRenovation && (
                    <>
                      <Descriptions.Item label={translate('合同号')}>
                        {readText(mobile.contractNo) || translate('未生成')}
                      </Descriptions.Item>
                      <Descriptions.Item label={translate('合同状态')}>
                        {mobile.contractSigned
                          ? translate('已签署')
                          : mobile.contractNo
                            ? translate('待签署')
                            : translate('未生成')}
                      </Descriptions.Item>
                      <Descriptions.Item label={translate('签署时间')}>
                        {dateText(mobile.contractSignedAt)}
                      </Descriptions.Item>
                      <Descriptions.Item label={translate('合同金额')}>
                        {formatCurrency(order.amount, 2)}
                      </Descriptions.Item>
                    </>
                  )}
                  <Descriptions.Item label={translate('电子工单')}>
                    {readText(worksheet.no) || translate('未生成')}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('设计文件')}>
                    <Space direction="vertical">
                      {designFiles.length ? (
                        <Image.PreviewGroup>
                          {designFiles.map((url) => <Image key={url} src={url} width={56} />)}
                        </Image.PreviewGroup>
                      ) : "-"}
                      {canUploadDesign && ["PENDING", "PROCESSING"].includes(order.status) &&
                      task.phase === "design" && mobile.contractSigned === true &&
                      mobile.designConfirmed !== true ? (
                        <DesignUpload orderId={order.id} onUploaded={onReviewed} />
                      ) : null}
                    </Space>
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('检测结果')} span={2}>
                    {readText(detection.result) || "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('检测项目')} span={2}>
                    {stringArray(detection.items).length
                      ? stringArray(detection.items).join("、")
                      : "-"}
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card size="small" title={translate('报价与费用明细')}>
                <Descriptions
                  column={1}
                  size="small"
                  bordered
                  labelStyle={{ width: 130 }}
                >
                  <Descriptions.Item label={translate('上门费')}>
                    {formatCurrency(visitFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('手工费')}>
                    {formatCurrency(laborFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('辅材费')}>
                    {formatCurrency(auxFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('主材费')}>
                    {formatCurrency(mainMaterialFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('紧急费')}>
                    {formatCurrency(urgentFee, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('报价合计')}>
                    <Text strong>
                      {formatCurrency(quotePreview || quoteGross ? quoteGross : order.amount, 2)}
                    </Text>
                  </Descriptions.Item>
                  {visitFeeWaived && visitFee > 0 ? (
                    <Descriptions.Item label={translate('确认维修减免')}>
                      <Text type="success">- {formatCurrency(visitFee, 2)}</Text>
                    </Descriptions.Item>
                  ) : null}
                  <Descriptions.Item label={translate('优惠金额')}>
                    <Text type="danger">- {formatCurrency(discount, 2)}</Text>
                  </Descriptions.Item>
                  <Descriptions.Item label={translate('增项合计')}>
                    {formatCurrency(approvedAdditionTotal, 2)}
                  </Descriptions.Item>
                  <Descriptions.Item label={translate(quotePreview ? '待确认应收' : '应收合计')}>
                    <Text strong style={{ color: "#cf1322" }}>
                      {formatCurrency(quotePreview?.payable ?? order.amount, 2)}
                    </Text>
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card size="small" title={translate(quotePreview ? '分期预览' : '付款记录')}>
                {displayedPayments.length ? (
                  <Space
                    direction="vertical"
                    size={8}
                    style={{ width: "100%" }}
                  >
                    {displayedPayments.map((payment, index) => (
                      <div
                        key={`${String(payment.id ?? index)}-${index}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <Space size={6}>
                          <Text>{readText(payment.name) || translate('服务费用')}</Text>
                          <PaymentTag status={payment.status} />
                          <Text type="secondary">{translate('支付方式')}：{String(payment.method) === 'membership_card'
                            ? translate('次卡权益抵扣')
                            : payment.status === 'paid' ? translate('银行卡 / 电子钱包') : translate('待支付')}</Text>
                        </Space>
                        <Text strong>
                          {formatCurrency(numberValue(payment.originalAmount ?? payment.amount), 2)}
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
                      <Text type="secondary">{translate('已收金额')}</Text>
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
                    description={translate('暂无付款记录')}
                  />
                )}
              </Card>

              {/* 照片档案墙 */}
              <Card size="small" title={translate('照片档案')}>
                <Row gutter={[16, 16]}>
                  {photoGroups.map((group) => (
                    <Col xs={24} md={12} xl={8} key={group.title}>
                      <PhotoGroup title={group.title} images={group.images} />
                    </Col>
                  ))}
                </Row>
                {repairLogs.length > 0 && (
                  <Space direction="vertical" style={{ display: 'flex', marginTop: 16 }}>
                    <Text strong>{translate('施工日志')}</Text>
                    {repairLogs.map((log, index) => (
                      <Card key={index} size="small"
                        title={[log.date, log.technicianName].filter(Boolean).join(' · ')}>
                        {readText(log.description) && <p>{readText(log.description)}</p>}
                        <Row gutter={[16, 12]}>
                          <Col xs={24} sm={12}>
                            <PhotoGroup title={translate('上门前 / 施工前')} images={uniqueImages(stringArray(log.beforePhotos))} />
                          </Col>
                          <Col xs={24} sm={12}>
                            <PhotoGroup title={translate('完工后')} images={uniqueImages(stringArray(log.afterPhotos))} />
                          </Col>
                        </Row>
                      </Card>
                    ))}
                  </Space>
                )}
              </Card>

              {/* 增项记录 */}
              <Card
                size="small"
                title={translate('增项记录{0}', [additions.length ? `（${additions.length}）` : ""])}
              >
                <Table<Doc>
                  rowKey={(record, index) => String(record.id ?? index)}
                  size="small"
                  columns={additionColumns}
                  dataSource={additions}
                  pagination={false}
                  scroll={{ x: 560 }}
                  locale={{ emptyText: translate('暂无增项') }}
                />
              </Card>
            </Space>
          </Col>
          <Col xs={24} lg={10} xl={9}>
            {/* 流程日志 */}
            <Card size="small" title={translate('订单流转轨迹')}>
              {logs.length ? (
                <Timeline
                  items={logs.map((log, index) => ({
                    key: `${log.time}-${index}`,
                    color: logColor(log.action, log.type),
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
                            {logLabel(log.action, log.text)}
                          </Text>
                        </div>
                      </Space>
                    ),
                  }))}
                />
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={translate('暂无流转记录')}
                />
              )}
            </Card>
          </Col>
        </Row>
      </Space>
    </Drawer>
  );
}
