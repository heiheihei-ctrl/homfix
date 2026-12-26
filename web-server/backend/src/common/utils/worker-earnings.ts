import { OrderStatus, type MobileAccount, type Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { constructionAssignments, workerOrderScope } from '../../mobile/construction-team';
import { activeClaim } from '../../mobile/after-sale-tickets';
import { document, records, text, type Document } from '../../mobile/mobile.utils';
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
  requested: number;
  withdrawals: Document[];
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
  const [rows, readSplit] = await Promise.all([
    prisma.order.findMany({
      where: {
        AND: [{ OR: [workerOrderScope(technicianId), { projectManagerId: technicianId, managerDispatch: true },
          { managerDispatch: true, mobileData: { path: ['reviewDesigner', 'id'], equals: technicianId } }] }],
        status: OrderStatus.COMPLETED,
        updatedAt: { gte: startOfMonthMY() },
      },
      select: { technicianId: true, projectManagerId: true, managerDispatch: true, updatedAt: true,
        serviceName: true, amount: true, taskData: true, mobileData: true },
    }),
    orderCommissionReader(prisma),
  ]);
  const today = startOfDayMY();
  let monthEarnings = 0;
  let todayEarnings = 0;
  for (const row of rows) {
    const income = personalIncome(row, technicianId, readSplit(row));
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
  row: { technicianId: number | null; projectManagerId?: number | null; managerDispatch?: boolean;
    taskData: unknown; mobileData: unknown },
  id: number,
  split: { technicianAmount: number; designerAmount: number; projectManagerAmount?: number },
): number | null {
  const members = completedCrew(row);
  const index = members.findIndex(member => member.id === id);
  const designerId = Number(document(document(row.mobileData).reviewDesigner).id);
  const design = row.managerDispatch && designerId === id ? split.designerAmount : 0;
  const manager = row.managerDispatch && row.projectManagerId === id ? (split.projectManagerAmount ?? 0) : 0;
  if (index < 0) return design + manager > 0 ? round2(design + manager) : null;
  const execution = !members[index].construction && document(row.taskData).phase === 'design'
    ? split.designerAmount : crewShare(split.technicianAmount, index, members.length);
  return round2(execution + (document(row.taskData).phase === 'design' ? 0 : design) + manager);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const cents = (value: unknown) => Math.round(Number(value) * 100);

function indexWithdrawals(withdrawals: Document[]) {
  const allocated = new Map<string, { paid: number; held: number }>();
  let requested = 0;
  for (const row of withdrawals) {
    if (row.status === 'REJECTED') continue;
    const amount = cents(row.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) continue;
    requested += amount;
    const key = row.status === 'PAID' ? 'paid' : 'held';
    const add = (orderNo: string, value: number) => {
      const id = String(row.technicianId) + ':' + orderNo;
      const balance = allocated.get(id) ?? { paid: 0, held: 0 };
      balance[key] += value;
      allocated.set(id, balance);
    };
    let remaining = amount;
    for (const part of records(row.allocations)) {
      const value = cents(part.amount);
      if (!part.orderNo || !Number.isSafeInteger(value) || value <= 0 || value > remaining) continue;
      add(String(part.orderNo), value);
      remaining -= value;
    }
    // Legacy withdrawals have no order references. Reserve them oldest order first.
    if (remaining) add('', remaining);
  }
  return { allocated, requested };
}

// Both payout paths lock the same completed orders in ID order. Restrict the
// subsequent read to these IDs so newly completed orders wait for the next run.
export async function lockSettlementOrders(db: Prisma.TransactionClient, technicianId: number) {
  const locked = await db.$queryRaw<{ id: number }[]>`SELECT id FROM orders
    WHERE status = 'COMPLETED' AND (technician_id = ${technicianId}
      OR (manager_dispatch = true AND project_manager_id = ${technicianId})
      OR (manager_dispatch = true AND (mobile_data->'reviewDesigner'->>'id') = ${String(technicianId)})
      OR (task_data->'constructionAssignments') ? ${String(technicianId)})
    ORDER BY id FOR UPDATE`;
  return locked.map(row => row.id);
}

/** Shared per-order balances, in cents. Pending withdrawals hold funds until rejected. */
export async function loadSettlementLedger(
  db: Prisma.TransactionClient,
  technicianId?: number,
  lockedIds?: number[],
) {
  const [orders, technicians, readSplit, withdrawalRows] = await Promise.all([
    db.order.findMany({
      where: {
        AND: technicianId === undefined ? undefined : [{ OR: [workerOrderScope(technicianId),
          { projectManagerId: technicianId, managerDispatch: true },
          { managerDispatch: true, mobileData: { path: ['reviewDesigner', 'id'], equals: technicianId } }] }],
        status: OrderStatus.COMPLETED,
        id: lockedIds ? { in: lockedIds } : undefined,
      },
      orderBy: { id: 'asc' },
    }),
    db.technician.findMany({
      where: { id: technicianId }, select: { id: true, name: true, role: true },
    }),
    orderCommissionReader(db),
    db.managementRecord.findMany({
      where: {
        module: 'withdrawals',
        OR: technicianId === undefined ? undefined : [technicianId, String(technicianId)]
          .map(value => ({ data: { path: ['technicianId'], equals: value } })),
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  const byId = new Map(technicians.map(row => [row.id, row]));
  const orderNos = orders.map(row => row.orderNo);
  const [settlements, receipts] = await Promise.all([
    db.technicianSettlement.findMany({
      where: { orderNo: { in: orderNos } }, select: { orderNo: true },
    }),
    db.payment.groupBy({
      by: ['orderNo', 'status'],
      where: { orderNo: { in: orderNos }, status: { in: ['SUCCESS', 'REFUNDED'] } },
      _sum: { amount: true },
    }),
  ]);
  const closed = new Set(settlements.map(row => row.orderNo));
  const net = new Map<string, number>();
  for (const row of receipts) {
    const amount = cents(row._sum.amount);
    net.set(row.orderNo, (net.get(row.orderNo) ?? 0) + (row.status === 'REFUNDED' ? -amount : amount));
  }

  const withdrawals: Document[] = withdrawalRows.map(row => ({ ...document(row.data), id: row.id }));
  const { allocated, requested } = indexWithdrawals(withdrawals);

  const entries = orders.flatMap(order => {
    const split = readSplit(order);
    const details = document(order.mobileData);
    const crew = completedCrew(order);
    const due = cents(split.orderTotal);
    const refundStatus = String(document(details.refundRequest).status).toLowerCase();
    const eligible = due > 0 && due === cents(order.amount) && (net.get(order.orderNo) ?? 0) >= due &&
      details.state !== 'refund_pending' && !activeClaim(details) && !['pending', 'approved'].includes(refundStatus) &&
      document(details.afterSale).refundStatus !== 'PENDING';
    const participants = [...crew];
    const designerId = Number(document(details.reviewDesigner).id);
    if (order.managerDispatch && Number.isSafeInteger(designerId) && designerId > 0 && !participants.some(member => member.id === designerId)) {
      participants.push({ id: designerId, name: '', construction: false });
    }
    if (order.managerDispatch && order.projectManagerId && !participants.some(member => member.id === order.projectManagerId)) {
      participants.push({ id: order.projectManagerId, name: '', construction: false });
    }
    return participants.flatMap(({ id, construction }, index) => {
      if (!id || (technicianId !== undefined && id !== technicianId)) return [];
      const technician = byId.get(id);
      if (!technician) return [];
      const execution = index < crew.length ? (!construction && document(order.taskData).phase === 'design'
        ? split.designerAmount : crewShare(split.technicianAmount, index, crew.length)) : 0;
      const design = order.managerDispatch && designerId === id && document(order.taskData).phase !== 'design' ? split.designerAmount : 0;
      const income = cents(execution + design + (order.managerDispatch && order.projectManagerId === id
        ? (split.projectManagerAmount ?? 0) : 0));
      if (!Number.isSafeInteger(income) || income < 0 || income > due) return [];
      const manual = document(details.crewSettlements)[String(id)];
      const finalized = closed.has(order.orderNo) || Boolean(manual);
      const reserved = allocated.get(id + ':' + order.orderNo);
      const paid = finalized ? income : Math.min(income, reserved?.paid ?? 0);
      const held = finalized ? 0 : reserved?.held ?? 0;
      const available = eligible ? Math.max(0, income - paid - held) : 0;
      const legacy = allocated.get(id + ':');
      // A prior manual settlement may already have applied part of the legacy balance.
      if (legacy && finalized) legacy.paid -= Number(document(manual).legacyPaidCents ?? 0);
      return [{ order, technician, split, crew, index, income, eligible, available, held, paid, legacyPaid: 0 }];
    });
  });
  for (const entry of entries) {
    const legacy = allocated.get(entry.technician.id + ':');
    if (!legacy || !entry.available) continue;
    entry.legacyPaid = Math.min(entry.available, Math.max(0, legacy.paid));
    entry.paid += entry.legacyPaid;
    entry.available -= entry.legacyPaid;
    legacy.paid -= entry.legacyPaid;
    const held = Math.min(entry.available, legacy.held);
    entry.held += held;
    entry.available -= held;
    legacy.held -= held;
  }
  return { entries, withdrawals, requested: requested / 100 };
}

export async function loadWorkerEarnings(
  prisma: Prisma.TransactionClient,
  account: MobileAccount,
): Promise<WorkerEarningsResult> {
  const { entries, withdrawals, requested } = await loadSettlementLedger(prisma, account.technicianId ?? -1);
  const items = entries.map(({ order, split, income, paid }): WorkerEarningItem => ({
    id: String(order.id),
    orderNo: order.orderNo,
    taskTitle: text(order.serviceName),
    laborFee: income / 100,
    income: income / 100,
    orderAmount: split.orderTotal,
    incomeRatio: split.orderTotal > 0 ? income / 100 / split.orderTotal : 0,
    settled: paid === income,
    date: order.updatedAt.toISOString(),
  })).sort((a, b) => b.date.localeCompare(a.date));
  const total = entries.reduce((sum, entry) => sum + entry.income, 0) / 100;
  const settled = entries.reduce((sum, entry) => sum + entry.paid, 0) / 100;
  const pending = round2(total - settled);
  const withdrawalBase = entries.reduce((sum, entry) => sum + entry.available, 0) / 100;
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
    withdrawals: withdrawals.map(({ id, amount, status, requestedAt }) => ({ id, amount, status, requestedAt })),
    requested,
    monthEarnings,
    todayEarnings,
  };
}
