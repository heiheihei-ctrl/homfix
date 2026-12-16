import { OrderStatus, type MobileAccount } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { constructionAssignments, workerOrderScope } from '../../mobile/construction-team';
import { document, text } from '../../mobile/mobile.utils';
import { orderCommissionReader } from '../../services/order-commission';

/** 服务者端单笔订单收益 */
export interface WorkerEarningItem {
  id: string;
  orderNo: string;
  taskTitle: ReturnType<typeof text>;
  /** 兼容旧字段：现在表示该服务者本单实际分成收入 */
  laborFee: number;
  /** 该服务者本单实际分成收入 */
  income: number;
  /** 订单总额 */
  orderAmount: number;
  /** 收入占订单总额比例（0-1） */
  incomeRatio: number;
  settled: boolean;
  date: string;
}

export interface WorkerEarningsResult {
  items: WorkerEarningItem[];
  total: number;
  settled: number;
  pending: number;
  withdrawalBase: number;
  /** 本月收入（马来西亚时区自然月） */
  monthEarnings: number;
  /** 今日收入（马来西亚时区自然日） */
  todayEarnings: number;
}

const MY_OFFSET_MS = 8 * 3600_000;

function startOfMonthMY(): Date {
  const now = new Date();
  const local = new Date(now.getTime() + MY_OFFSET_MS);
  local.setUTCDate(1);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - MY_OFFSET_MS);
}

function startOfDayMY(): Date {
  const now = new Date();
  const local = new Date(now.getTime() + MY_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - MY_OFFSET_MS);
}

export async function loadWorkboardEarnings(prisma: PrismaService, account: MobileAccount) {
  if (!account.technicianId) return { todayEarnings: 0, monthEarnings: 0 };
  const technicianId = account.technicianId;
  const [rows, technician, readSplit] = await Promise.all([
    prisma.order.findMany({
      where: {
        AND: [workerOrderScope(technicianId)],
        status: OrderStatus.COMPLETED,
        updatedAt: { gte: startOfMonthMY() },
      },
      select: { technicianId: true, updatedAt: true, serviceName: true, amount: true, taskData: true, mobileData: true },
    }),
    prisma.technician.findUnique({ where: { id: technicianId }, select: { role: true } }),
    orderCommissionReader(prisma),
  ]);
  const today = startOfDayMY();
  let monthEarnings = 0;
  let todayEarnings = 0;
  for (const row of rows) {
    const income = personalIncome(row, technicianId, technician?.role === 'DESIGNER', readSplit(row));
    if (income === null) continue;
    monthEarnings += income;
    if (row.updatedAt >= today) todayEarnings += income;
  }
  return { todayEarnings: round2(todayEarnings), monthEarnings: round2(monthEarnings) };
}

export function completedCrew(row: { technicianId: number | null; technicianName?: string | null; taskData: unknown }) {
  const team = Object.entries(constructionAssignments(row.taskData));
  if (!team.length) return [{ id: row.technicianId, name: row.technicianName, construction: false }];
  return team.filter(([, member]) => member.status === 'waiting_confirm' || member.status === 'done')
    .map(([key, member]) => ({
      id: Number(key),
      name: String(member.assigneeName || (Number(key) === row.technicianId && row.technicianName) || '#' + key),
      construction: true,
    }))
    .filter(member => Number.isSafeInteger(member.id) && member.id > 0)
    .sort((a, b) => a.id - b.id);
}

// Assign leftover cents in technician ID order, independently of query order.
export function crewShare(amount: number, index: number, count: number) {
  const cents = Math.round(amount * 100);
  return (Math.floor(cents / count) + (index < cents % count ? 1 : 0)) / 100;
}

function personalIncome(
  row: { technicianId: number | null; taskData: unknown },
  id: number,
  designer: boolean,
  split: { technicianAmount: number; designerAmount: number },
): number | null {
  const members = completedCrew(row);
  const index = members.findIndex(member => member.id === id);
  if (index < 0) return null;
  return designer && !members[index].construction ? split.designerAmount
    : crewShare(split.technicianAmount, index, members.length);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 计算服务者（技师 / 设计师）的已完成订单收入。
 * 每条订单按服务项目上配置的分账规则计算本人应得部分，
 * 设计师取设计师分成，技师取技师分成。
 */
export async function loadWorkerEarnings(
  prisma: PrismaService,
  account: MobileAccount,
): Promise<WorkerEarningsResult> {
  const [rows, technician, readSplit] = await Promise.all([
    prisma.order.findMany({
      where: {
        AND: [workerOrderScope(account.technicianId ?? -1)],
        status: OrderStatus.COMPLETED,
      },
      orderBy: { updatedAt: 'desc' },
    }),
    account.technicianId
      ? prisma.technician.findUnique({ where: { id: account.technicianId } })
      : null,
    orderCommissionReader(prisma),
  ]);

  const isDesigner = technician?.role === 'DESIGNER';

  const completed = rows.flatMap(row => {
    const split = readSplit(row);
    const income = personalIncome(row, account.technicianId ?? -1, isDesigner, split);
    return income === null ? [] : [{ row, split, income }];
  });
  const orderNos = completed.map(({ row }) => row.orderNo);
  const settlements = orderNos.length ? await prisma.technicianSettlement.findMany({
    where: { orderNo: { in: orderNos } }, select: { orderNo: true },
  }) : [];
  const settledOrders = new Set(settlements.map(item => item.orderNo));
  const receipts = await prisma.payment.groupBy({
    by: ['orderNo'],
    where: { orderNo: { in: orderNos }, status: 'SUCCESS' },
    _sum: { amount: true },
  });
  const receiptsByOrder = new Map(receipts.map((receipt) => [receipt.orderNo, receipt._sum.amount]));
  const items = completed.map(({ row, split, income }): WorkerEarningItem => {
    return {
      id: String(row.id),
      orderNo: row.orderNo,
      taskTitle: text(row.serviceName),
      laborFee: income,
      income,
      orderAmount: split.orderTotal,
      incomeRatio: split.orderTotal > 0 ? income / split.orderTotal : 0,
      settled: settledOrders.has(row.orderNo) ||
        Boolean(document(document(row.mobileData).crewSettlements)[String(account.technicianId)]),
      date: row.updatedAt.toISOString(),
    };
  });

  const total = round2(items.reduce((sum, item) => sum + item.income, 0));
  const settled = round2(
    items
      .filter((item) => item.settled)
      .reduce((sum, item) => sum + item.income, 0),
  );
  const pending = round2(total - settled);
  // Preserve the existing receipt-based withdrawal limit independently of settlement labels.
  const withdrawalBase = round2(items.reduce((sum, item) =>
    !item.settled && Number(receiptsByOrder.get(item.orderNo) ?? 0) < item.orderAmount
      ? sum + item.income : sum, 0));
  const monthStart = startOfMonthMY().getTime();
  const dayStart = startOfDayMY().getTime();
  const monthEarnings = round2(
    items
      .filter((item) => new Date(item.date).getTime() >= monthStart)
      .reduce((sum, item) => sum + item.income, 0),
  );
  const todayEarnings = round2(
    items
      .filter((item) => new Date(item.date).getTime() >= dayStart)
      .reduce((sum, item) => sum + item.income, 0),
  );

  return {
    items,
    total,
    settled,
    pending,
    withdrawalBase,
    monthEarnings,
    todayEarnings,
  };
}
