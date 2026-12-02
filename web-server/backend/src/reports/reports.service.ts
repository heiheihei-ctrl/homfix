import { Injectable } from '@nestjs/common';
import { LeadSource, LeadStatus, OrderStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { decimalToNumber, formatDateMY, formatMonthMY, startOfTodayMY } from '../common/utils/number';

export interface LeadsReport {
  /** 近 30 天每日新增线索 */
  trend: Array<{ date: string; count: number }>;
  bySource: Array<{ source: LeadSource; count: number }>;
  /** 转化漏斗 */
  funnel: Array<{ stage: LeadStatus; count: number }>;
  byCity: Array<{ city: string; count: number }>;
  total: number;
  conversionRate: number;
}

export interface RevenueReport {
  /** 近 6 个月：合同额 vs 实收 */
  monthly: Array<{ month: string; contract: number; received: number }>;
  byCategory: Array<{ category: string; amount: number; orders: number }>;
  byCity: Array<{ city: string; amount: number }>;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async leads(): Promise<LeadsReport> {
    const since = new Date(startOfTodayMY().getTime() - 29 * 86400_000);

    const [recent, bySource, byStatus, byCity, total] = await Promise.all([
      this.prisma.lead.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      this.prisma.lead.groupBy({ by: ['source'], _count: { _all: true } }),
      this.prisma.lead.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.lead.groupBy({ by: ['city'], _count: { _all: true } }),
      this.prisma.lead.count(),
    ]);

    const trendMap = new Map<string, number>();
    for (let index = 0; index < 30; index += 1) {
      trendMap.set(formatDateMY(new Date(since.getTime() + index * 86400_000)), 0);
    }
    recent.forEach((lead) => {
      const key = formatDateMY(lead.createdAt);
      trendMap.set(key, (trendMap.get(key) ?? 0) + 1);
    });

    // 漏斗：每个阶段包含"已经走到该阶段及之后"的线索
    const statusCount = new Map(byStatus.map((row) => [row.status, row._count._all]));
    const order: LeadStatus[] = [LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.QUOTED, LeadStatus.WON];
    const funnel = order.map((stage, index) => ({
      stage,
      count: order.slice(index).reduce((sum, s) => sum + (statusCount.get(s) ?? 0), 0) +
        (index === 0 ? statusCount.get(LeadStatus.LOST) ?? 0 : 0),
    }));

    const won = statusCount.get(LeadStatus.WON) ?? 0;

    return {
      trend: [...trendMap.entries()].map(([date, count]) => ({ date, count })),
      bySource: bySource
        .map((row) => ({ source: row.source, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
      funnel,
      byCity: byCity
        .map((row) => ({ city: row.city, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
      total,
      conversionRate: total === 0 ? 0 : Number((won / total).toFixed(4)),
    };
  }

  async revenue(): Promise<RevenueReport> {
    const since = new Date();
    since.setMonth(since.getMonth() - 5);
    since.setDate(1);

    const [orders, payments, byCategory, byCity] = await Promise.all([
      this.prisma.order.findMany({
        where: { createdAt: { gte: since }, status: { not: OrderStatus.CANCELLED } },
        select: { createdAt: true, amount: true },
      }),
      this.prisma.payment.findMany({
        where: { paidAt: { gte: since }, status: PaymentStatus.SUCCESS },
        select: { paidAt: true, amount: true },
      }),
      this.prisma.order.groupBy({
        by: ['category'],
        where: { status: { not: OrderStatus.CANCELLED } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['city'],
        where: { status: { not: OrderStatus.CANCELLED } },
        _sum: { amount: true },
      }),
    ]);

    const monthly = new Map<string, { month: string; contract: number; received: number }>();
    for (let index = 0; index < 6; index += 1) {
      const date = new Date(since);
      date.setMonth(since.getMonth() + index);
      const key = formatMonthMY(date);
      monthly.set(key, { month: key, contract: 0, received: 0 });
    }
    orders.forEach((order) => {
      const row = monthly.get(formatMonthMY(order.createdAt));
      if (row) row.contract += decimalToNumber(order.amount);
    });
    payments.forEach((payment) => {
      const row = monthly.get(formatMonthMY(payment.paidAt));
      if (row) row.received += decimalToNumber(payment.amount);
    });

    return {
      monthly: [...monthly.values()],
      byCategory: byCategory
        .map((row) => ({
          category: row.category,
          amount: decimalToNumber(row._sum.amount),
          orders: row._count._all,
        }))
        .sort((a, b) => b.amount - a.amount),
      byCity: byCity
        .map((row) => ({ city: row.city, amount: decimalToNumber(row._sum.amount) }))
        .sort((a, b) => b.amount - a.amount),
    };
  }
}
