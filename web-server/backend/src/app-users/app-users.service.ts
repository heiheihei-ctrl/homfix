import { Injectable, NotFoundException } from '@nestjs/common';
import { MobileAccount } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { document } from '../mobile/mobile.utils';
import { toPage, type PageResult } from '../common/dto/pagination.dto';
import type { QueryAppUserDto, UpdateAppUserDto } from './dto/app-user.dto';

export interface AppUserView {
  id: string;
  kind: string;
  name: string;
  phone: string;
  email: string | null;
  verified: boolean;
  memberLevel: string;
  technicianId: number | null;
  blocked: boolean;
  orderCount: number;
  createdAt: Date;
}

const localized = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const entry = value as Record<string, unknown>;
    return String(entry.zh ?? entry['zh-CN'] ?? entry.en ?? '');
  }
  return '';
};

@Injectable()
export class AppUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QueryAppUserDto): Promise<PageResult<AppUserView>> {
    const [rows, groups] = await Promise.all([
      this.prisma.mobileAccount.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.order.groupBy({
        by: ['customerId'],
        where: { customerId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const orderCounts = new Map(
      groups.map((group) => [group.customerId, group._count._all]),
    );
    const keyword = query.keyword?.toLowerCase();
    const items = rows
      .filter((row) => !query.kind || row.kind === query.kind)
      .map((row) => this.toView(row, orderCounts))
      .filter((row) => {
        if (!keyword) return true;
        return [row.name, row.phone, row.email ?? ''].some((value) =>
          value.toLowerCase().includes(keyword),
        );
      });
    const start = (query.page - 1) * query.pageSize;
    return toPage(items.slice(start, start + query.pageSize), items.length, query);
  }

  async update(id: string, dto: UpdateAppUserDto): Promise<AppUserView> {
    const account = await this.prisma.mobileAccount.findUnique({ where: { id } });
    if (!account) throw new NotFoundException('App 用户不存在');
    const updated = await this.prisma.$transaction(async db => {
      const saved = await db.mobileAccount.update({
        where: { id }, data: { blocked: dto.blocked, tokenVersion: { increment: 1 } },
      });
      if (saved.technicianId && saved.kind === 'worker') {
        await db.technician.updateMany({
          where: { id: saved.technicianId, status: dto.blocked ? { in: ['AVAILABLE', 'BUSY'] } : 'DISABLED' },
          data: { status: dto.blocked ? 'DISABLED' : 'AVAILABLE' },
        });
      }
      return saved;
    });
    const orderCount = await this.prisma.order.count({ where: { customerId: id } });
    return this.toView(updated, new Map([[id, orderCount]]));
  }

  async remove(id: string): Promise<{ id: string }> {
    const account = await this.prisma.mobileAccount.findUnique({ where: { id } });
    if (!account) throw new NotFoundException('App 用户不存在');
    await this.prisma.mobileAccount.delete({ where: { id } });
    return { id };
  }

  private toView(account: MobileAccount, orderCounts: Map<string | null, number>): AppUserView {
    const profile = document(account.profile);
    return {
      id: account.id,
      kind: account.kind,
      name: String(profile.name ?? account.phone),
      phone: account.phone,
      email: account.email,
      verified: Boolean(profile.verified),
      memberLevel: localized(profile.memberLevel),
      technicianId: account.technicianId,
      blocked: account.blocked,
      orderCount: orderCounts.get(account.id) ?? 0,
      createdAt: account.createdAt,
    };
  }
}
