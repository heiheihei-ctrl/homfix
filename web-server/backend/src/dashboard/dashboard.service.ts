import { Injectable } from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  TechnicianStatus,
  type DashboardStats,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { decimalToNumber, formatDateMY, startOfTodayMY } from '../common/utils/number';
import type {
  DashboardStatsDto,
  DashboardTodoDto,
  DashboardTrendDto,
  RegionDistributionDto,
} from './dto/dashboard-stats.dto';

/** 城市元数据：显示名、中文名、所属州（与 GeoJSON name 一致）、坐标 */
const CITY_META: Record<string, { label: string; cn: string; state: string; coord: [number, number] }> = {
  深圳市: { label: 'SHENZHEN', cn: '深圳市', state: '广东省', coord: [114.0579, 22.5431] },
  'Kuala Lumpur': { label: 'KUALA LUMPUR', cn: '吉隆坡', state: 'Kuala Lumpur', coord: [101.6869, 3.139] },
  'Petaling Jaya': { label: 'PETALING JAYA', cn: '八打灵再也', state: 'Selangor', coord: [101.6068, 3.1073] },
  'Shah Alam': { label: 'SHAH ALAM', cn: '莎阿南', state: 'Selangor', coord: [101.5183, 3.0733] },
  Penang: { label: 'PENANG', cn: '槟城', state: 'Penang', coord: [100.3327, 5.4164] },
  Ipoh: { label: 'IPOH', cn: '怡保', state: 'Perak', coord: [101.0901, 4.5975] },
  'Johor Bahru': { label: 'JOHOR BAHRU', cn: '新山', state: 'Johor', coord: [103.7414, 1.4927] },
  Melaka: { label: 'MELAKA', cn: '马六甲', state: 'Melaka', coord: [102.2501, 2.1896] },
  Seremban: { label: 'SEREMBAN', cn: '芙蓉', state: 'Negeri Sembilan', coord: [101.9381, 2.7259] },
};

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** 工作台核心指标：全部取自真实业务表，保证与各模块一致 */
  async getStats(): Promise<DashboardStatsDto> {
    const today = startOfTodayMY();
    const yesterday = new Date(today.getTime() - 86400_000);
    const monthStart = startOfMonthMY(today);
    const lastMonthStart = startOfMonthMY(new Date(monthStart.getTime() - 86400_000));

    const [totalLeads, newLeads, leadsYesterday, contract, contractThisMonth, contractLastMonth] =
      await Promise.all([
        this.prisma.lead.count(),
        this.prisma.lead.count({ where: { createdAt: { gte: today } } }),
        this.prisma.lead.count({ where: { createdAt: { gte: yesterday, lt: today } } }),
        this.sumOrders({}),
        this.sumOrders({ createdAt: { gte: monthStart } }),
        this.sumOrders({ createdAt: { gte: lastMonthStart, lt: monthStart } }),
      ]);

    const [todayReceived, yesterdayReceived] = await Promise.all([
      this.sumPayments({ paidAt: { gte: today } }),
      this.sumPayments({ paidAt: { gte: yesterday, lt: today } }),
    ]);

    return {
      totalLeads,
      newLeads,
      totalContractAmount: contract,
      todayReceived,
      leadsGrowth: growth(newLeads, leadsYesterday),
      contractGrowth: growth(contractThisMonth, contractLastMonth),
      receivedGrowth: growth(todayReceived, yesterdayReceived),
      statDate: formatDateMY(today),
      updatedAt: new Date().toISOString(),
    };
  }

  /** 每日快照历史（用于报表/缓存校验） */
  async getHistory(days = 7): Promise<
    Array<{
      date: string;
      totalLeads: number;
      newLeads: number;
      totalContractAmount: number;
      todayReceived: number;
    }>
  > {
    const rows = await this.prisma.dashboardStats.findMany({
      orderBy: { statDate: 'desc' },
      take: Math.min(Math.max(days, 1), 90),
    });
    return rows.reverse().map((row) => ({
      date: toDateString(row),
      totalLeads: row.totalLeads,
      newLeads: row.newLeads,
      totalContractAmount: decimalToNumber(row.totalContractAmount),
      todayReceived: decimalToNumber(row.todayReceived),
    }));
  }

  private async sumOrders(where: Prisma.OrderWhereInput): Promise<number> {
    const result = await this.prisma.order.aggregate({
      where: { ...where, status: { not: OrderStatus.CANCELLED } },
      _sum: { amount: true },
    });
    return decimalToNumber(result._sum.amount);
  }

  private async sumPayments(where: Prisma.PaymentWhereInput): Promise<number> {
    const result = await this.prisma.payment.aggregate({
      where: { ...where, status: PaymentStatus.SUCCESS },
      _sum: { amount: true },
    });
    return decimalToNumber(result._sum.amount);
  }

  /** 城市维度分布（线索 + 订单 + 合同额），用于 ECharts 地图 */
  async getRegions(): Promise<RegionDistributionDto[]> {
    const [leads, orders] = await Promise.all([
      this.prisma.lead.groupBy({ by: ['city'], _count: { _all: true } }),
      this.prisma.order.groupBy({
        by: ['city'],
        where: { status: { not: OrderStatus.CANCELLED } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);

    const leadMap = new Map(leads.map((row) => [row.city, row._count._all]));
    const orderMap = new Map(orders.map((row) => [row.city, row]));
    const totalLeads = leads.reduce((sum, row) => sum + row._count._all, 0);

    return Object.entries(CITY_META)
      .map(([city, meta]) => {
        const leadCount = leadMap.get(city) ?? 0;
        const order = orderMap.get(city);
        return {
          city: meta.label,
          cityName: city,
          cityCn: meta.cn,
          state: meta.state,
          coord: meta.coord,
          leads: leadCount,
          orders: order?._count._all ?? 0,
          amount: decimalToNumber(order?._sum.amount),
          ratio: totalLeads === 0 ? 0 : Number((leadCount / totalLeads).toFixed(4)),
        };
      })
      .sort((a, b) => b.leads - a.leads);
  }

  /** 近 7 天新增线索与实收流水 */
  async getTrend(): Promise<DashboardTrendDto[]> {
    const today = startOfTodayMY();
    const since = new Date(today.getTime() - 6 * 86400_000);

    const [leads, payments] = await Promise.all([
      this.prisma.lead.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      this.prisma.payment.findMany({
        where: { paidAt: { gte: since }, status: PaymentStatus.SUCCESS },
        select: { paidAt: true, amount: true },
      }),
    ]);

    const map = new Map<string, DashboardTrendDto>();
    for (let index = 0; index < 7; index += 1) {
      const date = formatDateMY(new Date(since.getTime() + index * 86400_000));
      map.set(date, { date, leads: 0, received: 0 });
    }
    leads.forEach((lead) => {
      const row = map.get(formatDateMY(lead.createdAt));
      if (row) row.leads += 1;
    });
    payments.forEach((payment) => {
      const row = map.get(formatDateMY(payment.paidAt));
      if (row) row.received += decimalToNumber(payment.amount);
    });
    return [...map.values()];
  }

  /** 待办事项 + 最新订单 */
  async getTodo(): Promise<DashboardTodoDto> {
    const [pendingOrders, processingOrders, pendingAudits, pendingPayments, recent] =
      await Promise.all([
        this.prisma.order.count({ where: { status: OrderStatus.PENDING } }),
        this.prisma.order.count({ where: { status: OrderStatus.PROCESSING } }),
        this.prisma.technician.count({ where: { status: TechnicianStatus.PENDING_AUDIT } }),
        this.prisma.payment.count({ where: { status: PaymentStatus.PENDING } }),
        this.prisma.order.findMany({ orderBy: { createdAt: 'desc' }, take: 6 }),
      ]);

    return {
      pendingOrders,
      processingOrders,
      pendingAudits,
      pendingPayments,
      recentOrders: recent.map((order) => ({
        id: order.id,
        orderNo: order.orderNo,
        customerName: order.customerName,
        serviceName: order.serviceName,
        city: order.city,
        amount: decimalToNumber(order.amount),
        status: order.status,
        createdAt: order.createdAt,
      })),
    };
  }
}

function growth(current: number, previous: number | undefined): number {
  if (!previous) {
    return 0;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function toDateString(stats: DashboardStats): string {
  return new Date(stats.statDate).toISOString().slice(0, 10);
}

/** 本月 1 日 00:00（马来西亚时区） */
function startOfMonthMY(reference: Date): Date {
  const local = new Date(reference.getTime() + 8 * 3600_000);
  const first = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1));
  return new Date(first.getTime() - 8 * 3600_000);
}
