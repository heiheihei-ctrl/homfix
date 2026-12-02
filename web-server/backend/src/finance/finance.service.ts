import { Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, PaymentStatus, Prisma, type Payment } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { skipTake, toPage, type PageResult } from '../common/dto/pagination.dto';
import { decimalToNumber, formatMonthMY, startOfTodayMY } from '../common/utils/number';
import type { QueryPaymentDto } from './dto/finance.dto';

export type PaymentView = Omit<Payment, 'amount'> & { amount: number };

export interface FinanceOverview {
  todayReceived: number;
  monthReceived: number;
  /** 应收未收：服务中订单合同额 - 已收定金 */
  receivable: number;
  refunded: number;
  /** 平台抽成（按已收 15% 估算） */
  platformIncome: number;
}

export interface SettlementView {
  technicianName: string;
  orderCount: number;
  grossAmount: number;
  /** 平台佣金 15% */
  commission: number;
  /** 应结算给师傅 */
  payable: number;
  status: 'SETTLED' | 'PENDING';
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

const COMMISSION_RATE = 0.15;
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

    const [todayReceived, monthReceived, refunded, processing] = await Promise.all([
      sum({ status: PaymentStatus.SUCCESS, paidAt: { gte: today } }),
      sum({ status: PaymentStatus.SUCCESS, paidAt: { gte: monthStartUtc } }),
      sum({ status: PaymentStatus.REFUNDED }),
      this.prisma.order.findMany({
        where: { status: OrderStatus.PROCESSING },
        select: { orderNo: true, amount: true },
      }),
    ]);

    const processingNos = processing.map((order) => order.orderNo);
    const deposit = await sum({ status: PaymentStatus.SUCCESS, orderNo: { in: processingNos } });
    const contract = processing.reduce((total, order) => total + decimalToNumber(order.amount), 0);

    return {
      todayReceived,
      monthReceived,
      receivable: Math.max(0, contract - deposit),
      refunded,
      platformIncome: Math.round(monthReceived * COMMISSION_RATE * 100) / 100,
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

  /** 按师傅生成结算单（已完成订单），结算状态来自 technician_settlements 表 */
  async settlements(): Promise<SettlementView[]> {
    const [orders, settledRows] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: OrderStatus.COMPLETED, technicianName: { not: null } },
        select: { orderNo: true, technicianName: true, amount: true },
      }),
      this.prisma.technicianSettlement.findMany({ select: { orderNo: true } }),
    ]);
    const settledOrders = new Set(settledRows.map((row) => row.orderNo));

    const groups = new Map<
      string,
      { orderCount: number; settledCount: number; grossAmount: number }
    >();
    for (const order of orders) {
      const name = order.technicianName ?? '-';
      const group = groups.get(name) ?? { orderCount: 0, settledCount: 0, grossAmount: 0 };
      group.orderCount += 1;
      group.grossAmount += decimalToNumber(order.amount);
      if (settledOrders.has(order.orderNo)) group.settledCount += 1;
      groups.set(name, group);
    }

    return [...groups.entries()]
      .map(([technicianName, group]) => {
        const gross = Math.round(group.grossAmount * 100) / 100;
        const commission = Math.round(gross * COMMISSION_RATE * 100) / 100;
        return {
          technicianName,
          orderCount: group.orderCount,
          grossAmount: gross,
          commission,
          payable: Math.round((gross - commission) * 100) / 100,
          status:
            group.orderCount > 0 && group.settledCount === group.orderCount
              ? ('SETTLED' as const)
              : ('PENDING' as const),
        };
      })
      .sort((a, b) => b.grossAmount - a.grossAmount);
  }

  /** 将某位师傅的全部已完成订单标记为已结算 */
  async settleTechnician(technicianName: string): Promise<SettlementView[]> {
    const orders = await this.prisma.order.findMany({
      where: { status: OrderStatus.COMPLETED, technicianName },
      select: { orderNo: true, amount: true },
    });
    if (!orders.length) throw new NotFoundException('该师傅没有可结算的已完成订单');
    const paidAt = new Date();
    await this.prisma.$transaction(
      orders.map((order) =>
        this.prisma.technicianSettlement.upsert({
          where: { orderNo: order.orderNo },
          create: {
            orderNo: order.orderNo,
            amount: order.amount,
            commission: order.amount.mul(COMMISSION_RATE),
            paidAt,
          },
          update: { paidAt },
        }),
      ),
    );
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
