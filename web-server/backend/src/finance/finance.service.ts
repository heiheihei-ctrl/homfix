import { crewShare, loadSettlementLedger, lockSettlementOrders } from '../common/utils/worker-earnings';
import { orderCommissionReader, validateOrderSplit } from '../services/order-commission';
import { document, json } from '../mobile/mobile.utils';
import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { OrderStatus, PaymentStatus, Prisma, type Payment } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { skipTake, toPage, type PageResult } from '../common/dto/pagination.dto';
import { decimalToNumber, formatMonthMY, startOfTodayMY } from '../common/utils/number';
import type { QueryPaymentDto } from './dto/finance.dto';
import { recordTechnicianReminder } from '../management/message-reminder-events';

export type PaymentView = Omit<Payment, 'amount'> & { amount: number };

export interface FinanceOverview {
  todayReceived: number;
  monthReceived: number;
  /** 应收未收：服务中订单合同额 - 已收定金 */
  receivable: number;
  refunded: number;
  /** 平台抽成（按当月实收和服务分账比例计算） */
  platformIncome: number;
}

export interface SettlementView {
  technicianId: number;
  technicianName: string;
  orderCount: number;
  grossAmount: number;
  /** 平台管理费 */
  commission: number;
  /** 应结算给师傅 */
  payable: number;
  status: 'SETTLED' | 'PENDING' | 'WITHDRAWING';
}

export interface StatementView {
  month: string;
  orderCount: number;
  contractAmount: number;
  receivedAmount: number;
  refundedAmount: number;
  /** 回款率 */
  collectionRate: number;
}

const MY_OFFSET_MS = 8 * 3600_000;

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<FinanceOverview> {
    const today = startOfTodayMY();
    const monthStart = new Date(today.getTime() + MY_OFFSET_MS);
    monthStart.setUTCDate(1);
    const monthStartUtc = new Date(monthStart.getTime() - MY_OFFSET_MS);

    const sum = async (where: Prisma.PaymentWhereInput): Promise<number> => {
      const result = await this.prisma.payment.aggregate({ where, _sum: { amount: true } });
      return decimalToNumber(result._sum.amount);
    };

    const [todayReceived, monthPayments, refunded, processing, readSplit] = await Promise.all([
      sum({ status: PaymentStatus.SUCCESS, paidAt: { gte: today } }),
      this.prisma.payment.groupBy({
        by: ['orderNo'],
        where: { status: PaymentStatus.SUCCESS, paidAt: { gte: monthStartUtc } },
        _sum: { amount: true },
      }),
      sum({ status: PaymentStatus.REFUNDED }),
      this.prisma.order.findMany({
        where: { status: OrderStatus.PROCESSING },
        select: { orderNo: true, amount: true },
      }),
      orderCommissionReader(this.prisma),
    ]);
    const paidOrders = await this.prisma.order.findMany({
      where: { orderNo: { in: monthPayments.map((payment) => payment.orderNo) } },
    });
    const ordersByNo = new Map(paidOrders.map((order) => [order.orderNo, order]));
    let monthReceived = 0;
    let platformIncome = 0;
    for (const payment of monthPayments) {
      const amount = decimalToNumber(payment._sum.amount);
      monthReceived += amount;
      const order = ordersByNo.get(payment.orderNo);
      if (order) platformIncome += amount * readSplit(order).platformRatio;
    }

    const processingNos = processing.map((order) => order.orderNo);
    const deposit = await sum({ status: PaymentStatus.SUCCESS, orderNo: { in: processingNos } });
    const contract = processing.reduce((total, order) => total + decimalToNumber(order.amount), 0);

    return {
      todayReceived,
      monthReceived,
      receivable: Math.max(0, contract - deposit),
      refunded,
      platformIncome: Math.round(platformIncome * 100) / 100,
    };
  }

  async payments(query: QueryPaymentDto): Promise<PageResult<PaymentView>> {
    const where: Prisma.PaymentWhereInput = {
      method: query.method,
      status: query.status,
      paidAt: {
        gte: query.startDate ? new Date(`${query.startDate}T00:00:00+08:00`) : undefined,
        lte: query.endDate ? new Date(`${query.endDate}T23:59:59.999+08:00`) : undefined,
      },
      OR: query.keyword
        ? [
            { receiptNo: { contains: query.keyword, mode: 'insensitive' } },
            { orderNo: { contains: query.keyword, mode: 'insensitive' } },
            { customerName: { contains: query.keyword, mode: 'insensitive' } },
          ]
        : undefined,
    };
    const [rows, total, sum] = await this.prisma.$transaction([
      this.prisma.payment.findMany({ where, orderBy: { paidAt: 'desc' }, ...skipTake(query) }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.aggregate({ where, _sum: { amount: true } }),
    ]);
    return {
      ...toPage(
        rows.map((row) => ({ ...row, amount: decimalToNumber(row.amount) })),
        total,
        query,
      ),
      // 附带筛选条件下的金额合计
      ...{ totalAmount: decimalToNumber(sum._sum.amount) },
    } as PageResult<PaymentView> & { totalAmount: number };
  }

  async settlements(): Promise<SettlementView[]> {
    const { entries } = await loadSettlementLedger(this.prisma);
    const groups = new Map<number, SettlementView>();
    for (const entry of entries) {
      if (!entry.eligible) continue;
      const { technician, order, split, index, crew } = entry;
      const group: SettlementView = groups.get(technician.id) ?? {
        technicianId: technician.id, technicianName: technician.name, orderCount: 0,
        grossAmount: 0, commission: 0, payable: 0, status: 'SETTLED',
      };
      group.orderCount++;
      group.grossAmount += index < crew.length ? crewShare(Number(order.amount), index, crew.length) : 0;
      group.commission += index < crew.length ? crewShare(split.platformAmount, index, crew.length) : 0;
      // An in-flight application may still be rejected. Wait for a decision
      // before closing even the unrequested portion of this worker's share.
      if (entry.held > 0) {
        if (group.status !== 'PENDING') group.status = 'WITHDRAWING';
      } else if (entry.available > 0) {
        group.payable += entry.available;
        group.status = 'PENDING';
      }
      groups.set(technician.id, group);
    }
    return [...groups.values()].map(group => ({
      ...group,
      grossAmount: Math.round(group.grossAmount * 100) / 100,
      commission: Math.round(group.commission * 100) / 100,
      payable: group.payable / 100,
    })).sort((a, b) => b.grossAmount - a.grossAmount);
  }

  async settleTechnician(technicianId: number, actor: AuthenticatedUser, expectedPayable: number): Promise<SettlementView[]> {
    await this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE "technicianId" = ${technicianId} FOR UPDATE`;
      const account = await db.mobileAccount.findUnique({ where: { technicianId }, select: { id: true } });
      const ids = await lockSettlementOrders(db, technicianId);
      const { entries } = await loadSettlementLedger(db, technicianId, ids);
      const payable = entries.filter(entry => entry.available > 0 && entry.held === 0);
      const total = payable.reduce((sum, entry) => sum + entry.available, 0);
      if (!total || total !== Math.round(expectedPayable * 100)) {
        throw new ConflictException('待结算金额已变更，请刷新后重新确认。');
      }
      const paidAt = new Date();
      for (const { order, split, crew, available, legacyPaid } of payable) {
        validateOrderSplit(split);
        const details = document(order.mobileData);
        const paid = { ...document(details.crewSettlements) };
        paid[String(technicianId)] = {
          technicianId, paidAt: paidAt.toISOString(), amount: available / 100,
          settledBy: actor.username, settledById: actor.id, legacyPaidCents: legacyPaid,
        };
        await db.order.update({
          where: { id: order.id },
          data: {
            mobileData: json({ ...details, serviceSplit: split, crewSettlements: paid }),
            updatedAt: order.updatedAt,
          },
        });
        const designerId = Number(document(details.reviewDesigner).id);
        if (crew.every(member => paid[String(member.id)]) &&
            (!order.managerDispatch || !Number.isSafeInteger(designerId) || designerId <= 0 || paid[String(designerId)]) &&
            (!order.managerDispatch || !order.projectManagerId || paid[String(order.projectManagerId)])) {
          await db.technicianSettlement.create({
            data: { orderNo: order.orderNo, amount: order.amount, commission: split.platformAmount, paidAt },
          });
        }
        if (account) {
          await recordTechnicianReminder(db, account.id, {
            id: order.orderNo,
            triggerNode: 'TECH_COMMISSION_SETTLED',
            occurredAt: paidAt,
            orderNo: order.orderNo,
            details: { amount: available / 100 },
          });
        }
      }
    });
    return this.settlements();
  }

  /** 按月对账单（近 6 个月） */
  async statements(): Promise<StatementView[]> {
    const since = new Date();
    since.setMonth(since.getMonth() - 6);

    const [orders, payments] = await Promise.all([
      this.prisma.order.findMany({
        where: { createdAt: { gte: since }, status: { not: OrderStatus.CANCELLED } },
        select: { createdAt: true, amount: true },
      }),
      this.prisma.payment.findMany({
        where: { paidAt: { gte: since } },
        select: { paidAt: true, amount: true, status: true },
      }),
    ]);

    const map = new Map<string, StatementView>();
    const ensure = (month: string): StatementView => {
      let row = map.get(month);
      if (!row) {
        row = {
          month,
          orderCount: 0,
          contractAmount: 0,
          receivedAmount: 0,
          refundedAmount: 0,
          collectionRate: 0,
        };
        map.set(month, row);
      }
      return row;
    };

    orders.forEach((order) => {
      const row = ensure(formatMonthMY(order.createdAt));
      row.orderCount += 1;
      row.contractAmount += decimalToNumber(order.amount);
    });
    payments.forEach((payment) => {
      const row = ensure(formatMonthMY(payment.paidAt));
      const amount = decimalToNumber(payment.amount);
      if (payment.status === PaymentStatus.SUCCESS) row.receivedAmount += amount;
      if (payment.status === PaymentStatus.REFUNDED) row.refundedAmount += amount;
    });

    return [...map.values()]
      .map((row) => ({
        ...row,
        collectionRate:
          row.contractAmount === 0
            ? 0
            : Math.min(1, Number((row.receivedAmount / row.contractAmount).toFixed(4))),
      }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }
}
