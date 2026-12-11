import { OrderStatus, type MobileAccount } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { text } from '../../mobile/mobile.utils';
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
        technicianId,
        status: OrderStatus.COMPLETED,
        updatedAt: { gte: startOfMonthMY() },
      },
      select: { updatedAt: true, serviceName: true, amount: true, taskData: true, mobileData: true },
    }),
    prisma.technician.findUnique({ where: { id: technicianId }, select: { role: true } }),
    orderCommissionReader(prisma),
  ]);
  const today = startOfDayMY();
  let monthEarnings = 0;
  let todayEarnings = 0;
  for (const row of rows) {
    const split = readSplit(row);
    const income = technician?.role === 'DESIGNER' ? split.designerAmount : split.technicianAmount;
    monthEarnings += income;
    if (row.updatedAt >= today) todayEarnings += income;
  }
  return { todayEarnings: round2(todayEarnings), monthEarnings: round2(monthEarnings) };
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
        technicianId: account.technicianId ?? -1,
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

  const receipts = await prisma.payment.groupBy({
    by: ['orderNo'],
    where: { orderNo: { in: rows.map((row) => row.orderNo) }, status: 'SUCCESS' },
    _sum: { amount: true },
  });
  const receiptsByOrder = new Map(receipts.map((receipt) => [receipt.orderNo, receipt._sum.amount]));
  const items = rows.map((row): WorkerEarningItem => {
    const split = readSplit(row);
    const income = isDesigner ? split.designerAmount : split.technicianAmount;
    return {
      id: String(row.id),
      orderNo: row.orderNo,
      taskTitle: text(row.serviceName),
      laborFee: income,
      income,
      orderAmount: split.orderTotal,
      incomeRatio: isDesigner ? split.designerRatio : split.technicianRatio,
      settled: Number(receiptsByOrder.get(row.orderNo) ?? 0) >= split.orderTotal,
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
    monthEarnings,
    todayEarnings,
  };
}
