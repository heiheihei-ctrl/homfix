import { completedCrew, crewShare } from '../common/utils/worker-earnings';
import { orderCommissionReader, validateOrderSplit } from '../services/order-commission';
import { document, json } from '../mobile/mobile.utils';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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
  /** 平台抽成（按当月实收和服务分账比例计算） */
  platformIncome: number;
}

export interface SettlementView {
  technicianName: string;
  orderCount: number;
  grossAmount: number;
  /** 平台管理费 */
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

  /** 按师傅生成结算单（已完成订单），结算状态来自 technician_settlements 表 */
  async settlements(): Promise<SettlementView[]> {
    const [orders, settledRows, readSplit, designers] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: OrderStatus.COMPLETED },
      }),
      this.prisma.technicianSettlement.findMany(),
      orderCommissionReader(this.prisma),
      this.prisma.technician.findMany({ where: { role: 'DESIGNER' }, select: { id: true } }),
    ]);
    const settledOrders = new Map(settledRows.map((row) => [row.orderNo, row]));
    const designerIds = new Set(designers.map((row) => row.id));

    const groups = new Map<
      string,
      { orderCount: number; settledCount: number; grossAmount: number; commission: number; payable: number }
    >();
    for (const order of orders) {
      const members = completedCrew(order);
      const split = readSplit(order);
      const settlement = settledOrders.get(order.orderNo);
      const details = document(order.mobileData);
      const paid = document(details.crewSettlements);
      members.forEach(({ id, name, construction }, index) => {
        if (!name) return;
        const group = groups.get(name) ?? { orderCount: 0, settledCount: 0, grossAmount: 0, commission: 0, payable: 0 };
        group.orderCount++;
        group.grossAmount += crewShare(decimalToNumber(order.amount), index, members.length);
        if (settlement || paid[String(id)]) group.settledCount++;
        if (settlement && !details.serviceSplit) {
          group.commission += crewShare(Number(settlement.commission), index, members.length);
          group.payable += crewShare(Number(settlement.amount.minus(settlement.commission)), index, members.length);
        } else {
          group.commission += crewShare(split.platformAmount, index, members.length);
          group.payable += !construction && designerIds.has(id ?? -1)
            ? split.designerAmount : crewShare(split.technicianAmount, index, members.length);
        }
        groups.set(name, group);
      });
    }

    return [...groups.entries()]
      .map(([technicianName, group]) => {
        const gross = Math.round(group.grossAmount * 100) / 100;
        return {
          technicianName,
          orderCount: group.orderCount,
          grossAmount: gross,
          commission: Math.round(group.commission * 100) / 100,
          payable: Math.round(group.payable * 100) / 100,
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
    await this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: number }[]>`SELECT id FROM orders
        WHERE status = 'COMPLETED' AND (technician_name = ${technicianName}
          OR EXISTS (SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(task_data->'constructionAssignments') = 'object'
            THEN task_data->'constructionAssignments' ELSE '{}'::jsonb END) AS member
            WHERE member.value->>'assigneeName' = ${technicianName}))
        ORDER BY id FOR UPDATE`;
      const [rows, readSplit] = await Promise.all([
        transaction.order.findMany({
          where: { id: { in: locked.map(row => row.id) }, status: OrderStatus.COMPLETED },
        }),
        orderCommissionReader(transaction),
      ]);
      const orders = rows.filter(order => completedCrew(order).some(member => member.name === technicianName));
      if (!orders.length) throw new NotFoundException('该师傅没有可结算的已完成订单');
      const matchingIds = new Set(orders.flatMap(order => completedCrew(order)
        .filter(member => member.name === technicianName).map(member => member.id)));
      if (matchingIds.size > 1) throw new ConflictException('存在同名技师，请先核实结算人。');
      const existing = await transaction.technicianSettlement.findMany({
        where: { orderNo: { in: orders.map((order) => order.orderNo) } },
        select: { orderNo: true },
      });
      const settled = new Set(existing.map((row) => row.orderNo));
      const paidAt = new Date();
      for (const order of orders) {
        if (settled.has(order.orderNo)) continue;
        const split = readSplit(order);
        validateOrderSplit(split);
        const details = document(order.mobileData);
        const members = completedCrew(order);
        const paid = { ...document(details.crewSettlements) };
        if (members.length > 1) {
          for (const member of members) {
            if (member.name === technicianName) paid[String(member.id)] ??= paidAt.toISOString();
          }
          details.crewSettlements = paid;
        }
        if (!details.serviceSplit || members.length > 1) {
          await transaction.order.update({
            where: { id: order.id },
            data: { mobileData: json({ ...details, serviceSplit: split }), updatedAt: order.updatedAt },
          });
        }
        if (members.length > 1 && members.some(member => !paid[String(member.id)])) continue;
        await transaction.technicianSettlement.create({
          data: {
            orderNo: order.orderNo,
            amount: order.amount,
            commission: split.platformAmount,
            paidAt,
          },
        });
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
