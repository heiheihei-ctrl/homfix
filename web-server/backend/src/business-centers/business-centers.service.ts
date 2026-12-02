import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  BusinessCenterStatus,
  OrderStatus,
  PaymentStatus,
  Prisma,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { decimalToNumber, startOfTodayMY } from '../common/utils/number';
import type { CreateBusinessCenterDto, UpdateBusinessCenterDto } from './dto/business-center.dto';

/** 业务中心默认密码规则：账号 + 123456（与 seed 的 kl / kl123456 一致） */
const DEFAULT_PASSWORD_SUFFIX = '123456';

function defaultPassword(username: string): string {
  return `${username}${DEFAULT_PASSWORD_SUFFIX}`;
}

export interface BusinessCenterAccount {
  username: string;
}

export interface BusinessCenterView {
  id: number;
  code: string;
  name: string;
  manager: string;
  status: BusinessCenterStatus;
  /** 平台管理费比例（百分比，如 15） */
  feeRate: number;
  serviceArea: string;
  city: string;
  latitude: number;
  longitude: number;
  createdAt: Date;
  /** 统计：累计订单 / 合同额 / 师傅数 */
  orderCount: number;
  contractAmount: number;
  technicianCount: number;
  /** 业务中心登录账号（每个中心一个） */
  account: BusinessCenterAccount | null;
  /** 仅新增 / 重置密码时返回初始密码 */
  initialPassword?: string;
}

/** 业务中心首页概览 */
export interface BusinessCenterOverview {
  center: {
    id: number;
    code: string;
    name: string;
    manager: string;
    status: BusinessCenterStatus;
    feeRate: number;
    serviceArea: string;
    city: string;
    latitude: number;
    longitude: number;
  };
  stats: {
    todayOrders: number;
    pendingOrders: number;
    processingOrders: number;
    completedOrders: number;
    totalOrders: number;
    contractAmount: number;
    todayReceived: number;
    leads: number;
    technicians: number;
  };
  recentOrders: Array<{
    id: number;
    orderNo: string;
    customerName: string;
    serviceName: string;
    amount: number;
    status: OrderStatus;
    createdAt: Date;
  }>;
}

@Injectable()
export class BusinessCentersService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  /** 启动时兜底：每个业务中心都必须有一个可登录的业务中心账号 */
  async onModuleInit(): Promise<void> {
    try {
      await this.ensureAccounts();
    } catch (error) {
      console.error('[business-centers] 业务中心账号初始化失败', error);
    }
  }

  async list(): Promise<BusinessCenterView[]> {
    const [centers, orders, technicians, accounts] = await Promise.all([
      this.prisma.businessCenter.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.order.groupBy({
        by: ['city'],
        where: { status: { not: OrderStatus.CANCELLED } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.technician.groupBy({ by: ['city'], _count: { _all: true } }),
      this.prisma.user.findMany({
        where: { role: Role.branch, businessCenterId: { not: null } },
        select: { username: true, businessCenterId: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const orderMap = new Map(orders.map((row) => [row.city, row]));
    const techMap = new Map(technicians.map((row) => [row.city, row._count._all]));
    const accountMap = new Map(
      accounts
        .filter((row) => row.businessCenterId !== null)
        .map((row) => [row.businessCenterId as number, row.username]),
    );

    return centers.map((center) => ({
      id: center.id,
      code: center.code,
      name: center.name,
      manager: center.manager,
      status: center.status,
      feeRate: Math.round(decimalToNumber(center.feeRate) * 100),
      serviceArea: center.serviceArea,
      city: center.city,
      latitude: center.latitude,
      longitude: center.longitude,
      createdAt: center.createdAt,
      orderCount: orderMap.get(center.city)?._count._all ?? 0,
      contractAmount: decimalToNumber(orderMap.get(center.city)?._sum.amount),
      technicianCount: techMap.get(center.city) ?? 0,
      account: accountMap.has(center.id)
        ? { username: accountMap.get(center.id) as string }
        : null,
    }));
  }

  /** 业务中心首页概览：中心信息 + 本中心经营数据 */
  async overview(centerId: number | null | undefined): Promise<BusinessCenterOverview> {
    if (!centerId) throw new NotFoundException('当前账号未绑定业务中心');
    const center = await this.prisma.businessCenter.findUnique({ where: { id: centerId } });
    if (!center) throw new NotFoundException('业务中心不存在');

    const today = startOfTodayMY();
    const cityWhere = { city: center.city };
    const orderNos = (
      await this.prisma.order.findMany({ where: cityWhere, select: { orderNo: true } })
    ).map((row) => row.orderNo);

    const [statusGroups, contractAmount, todayReceived, leads, technicians, recent] =
      await Promise.all([
        this.prisma.order.groupBy({
          by: ['status'],
          where: cityWhere,
          _count: { _all: true },
        }),
        this.prisma.order.aggregate({
          where: { ...cityWhere, status: { not: OrderStatus.CANCELLED } },
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: {
            orderNo: { in: orderNos },
            status: PaymentStatus.SUCCESS,
            paidAt: { gte: today },
          },
          _sum: { amount: true },
        }),
        this.prisma.lead.count({ where: cityWhere }),
        this.prisma.technician.count({ where: cityWhere }),
        this.prisma.order.findMany({
          where: cityWhere,
          orderBy: { createdAt: 'desc' },
          take: 5,
        }),
      ]);

    const countOf = (status: OrderStatus) =>
      statusGroups.find((row) => row.status === status)?._count._all ?? 0;

    return {
      center: {
        id: center.id,
        code: center.code,
        name: center.name,
        manager: center.manager,
        status: center.status,
        feeRate: Math.round(decimalToNumber(center.feeRate) * 100),
        serviceArea: center.serviceArea,
        city: center.city,
        latitude: center.latitude,
        longitude: center.longitude,
      },
      stats: {
        todayOrders: await this.prisma.order.count({
          where: { ...cityWhere, createdAt: { gte: today } },
        }),
        pendingOrders: countOf(OrderStatus.PENDING),
        processingOrders: countOf(OrderStatus.PROCESSING),
        completedOrders: countOf(OrderStatus.COMPLETED),
        totalOrders: statusGroups.reduce((sum, row) => sum + row._count._all, 0),
        contractAmount: decimalToNumber(contractAmount._sum.amount),
        todayReceived: decimalToNumber(todayReceived._sum.amount),
        leads,
        technicians,
      },
      recentOrders: recent.map((order) => ({
        id: order.id,
        orderNo: order.orderNo,
        customerName: order.customerName,
        serviceName: order.serviceName,
        amount: decimalToNumber(order.amount),
        status: order.status,
        createdAt: order.createdAt,
      })),
    };
  }

  /** 新增业务中心：编码由系统生成，一个城市只允许一个中心，并自动开通登录账号 */
  async create(dto: CreateBusinessCenterDto): Promise<BusinessCenterView> {
    const duplicated = await this.prisma.businessCenter.findFirst({ where: { city: dto.city } });
    if (duplicated) {
      throw new ConflictException(`${dto.city} 已有业务中心（${duplicated.name}）`);
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const { center, username, password } = await this.prisma.$transaction(async (tx) => {
          const created = await tx.businessCenter.create({
            data: {
              code: await this.nextCode(),
              name: dto.name,
              manager: dto.manager,
              city: dto.city,
              serviceArea: dto.serviceArea,
              latitude: dto.latitude,
              longitude: dto.longitude,
              feeRate: new Prisma.Decimal(dto.feeRate).div(100),
              status: dto.status ?? BusinessCenterStatus.OPEN,
            },
          });
          const login = await this.createAccount(tx, created.id, created.code);
          return { center: created, ...login };
        });
        const list = await this.list();
        const view = list.find((item) => item.id === center.id) as BusinessCenterView;
        return { ...view, account: { username }, initialPassword: password };
      } catch (error) {
        const duplicatedCode =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!duplicatedCode || attempt === 4) throw error;
      }
    }
    throw new ConflictException('业务中心编码生成失败，请稍后重试');
  }

  /** 重置业务中心账号密码为默认规则（账号 + 123456），没有账号则补建 */
  async resetPassword(id: number): Promise<BusinessCenterAccount & { password: string }> {
    const center = await this.prisma.businessCenter.findUnique({ where: { id } });
    if (!center) throw new NotFoundException('业务中心不存在');

    const existing = await this.prisma.user.findFirst({
      where: { role: Role.branch, businessCenterId: id },
      orderBy: { id: 'asc' },
    });
    if (!existing) {
      const login = await this.createAccount(this.prisma, id, center.code);
      return { username: login.username, password: login.password };
    }

    const password = defaultPassword(existing.username);
    await this.prisma.user.update({
      where: { id: existing.id },
      data: { password: await bcrypt.hash(password, 10) },
    });
    return { username: existing.username, password };
  }

  /** 给没有账号的历史业务中心补建账号（启动时执行，幂等） */
  private async ensureAccounts(): Promise<void> {
    const centers = await this.prisma.businessCenter.findMany({
      select: { id: true, code: true },
      orderBy: { id: 'asc' },
    });
    const bound = await this.prisma.user.findMany({
      where: { role: Role.branch, businessCenterId: { not: null } },
      select: { businessCenterId: true },
    });
    const hasAccount = new Set(bound.map((row) => row.businessCenterId as number));

    for (const center of centers) {
      if (hasAccount.has(center.id)) continue;
      const login = await this.createAccount(this.prisma, center.id, center.code);
      console.log(
        `[business-centers] 已为 ${center.code} 补建登录账号 ${login.username} / ${login.password}`,
      );
    }
  }

  /**
   * 账号规则：中心编码小写去符号（KL → kl、BC-01 → bc01），重名时追加序号；
   * 初始密码固定为「账号 + 123456」。
   */
  private async createAccount(
    client: Prisma.TransactionClient | PrismaService,
    centerId: number,
    code: string,
  ): Promise<BusinessCenterAccount & { password: string }> {
    const username = await this.nextUsername(client, code, centerId);
    const password = defaultPassword(username);
    await client.user.create({
      data: {
        username,
        password: await bcrypt.hash(password, 10),
        role: Role.branch,
        businessCenterId: centerId,
      },
    });
    return { username, password };
  }

  /** 生成不与现有后台账号冲突的用户名 */
  private async nextUsername(
    client: Prisma.TransactionClient | PrismaService,
    code: string,
    centerId: number,
  ): Promise<string> {
    const base =
      code.toLowerCase().replace(/[^a-z0-9]/g, '') || `branch${centerId}`;
    for (let seq = 0; seq < 100; seq += 1) {
      const candidate = seq === 0 ? base : `${base}${seq + 1}`;
      const taken = await client.user.findUnique({ where: { username: candidate } });
      if (!taken) return candidate;
    }
    return `${base}${centerId}`;
  }

  /** 自动生成 BC-01、BC-02… */
  private async nextCode(): Promise<string> {
    const rows = await this.prisma.businessCenter.findMany({
      where: { code: { startsWith: 'BC-' } },
      select: { code: true },
    });
    const max = rows.reduce((acc, row) => {
      const matched = /^BC-(\d+)$/.exec(row.code);
      return matched ? Math.max(acc, Number(matched[1])) : acc;
    }, 0);
    return `BC-${String(max + 1).padStart(2, '0')}`;
  }

  async update(id: number, dto: UpdateBusinessCenterDto): Promise<BusinessCenterView> {
    const center = await this.prisma.businessCenter.findUnique({ where: { id } });
    if (!center) throw new NotFoundException('业务中心不存在');

    if (dto.city && dto.city !== center.city) {
      const duplicated = await this.prisma.businessCenter.findFirst({ where: { city: dto.city } });
      if (duplicated) {
        throw new ConflictException(`${dto.city} 已有业务中心（${duplicated.name}）`);
      }
    }

    const updated = await this.prisma.businessCenter.update({
      where: { id },
      data: {
        name: dto.name,
        manager: dto.manager,
        city: dto.city,
        serviceArea: dto.serviceArea,
        latitude: dto.latitude,
        longitude: dto.longitude,
        status: dto.status,
        feeRate: dto.feeRate === undefined ? undefined : new Prisma.Decimal(dto.feeRate).div(100),
      },
    });
    const list = await this.list();
    return list.find((item) => item.id === updated.id) as BusinessCenterView;
  }
}
