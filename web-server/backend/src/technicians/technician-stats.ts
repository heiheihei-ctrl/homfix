import { OrderStatus, type Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export interface TechnicianStats {
  /** 累计接单数（不含已取消订单） */
  orderCount: number;
  /** 客户评价平均分，暂无评价时为 0 */
  rating: number;
}

function reviewRating(value: Prisma.JsonValue): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rating = Number((value as Record<string, unknown>).rating);
  return Number.isFinite(rating) && rating > 0 ? rating : null;
}

/** 按订单数据实时统计师傅的接单数与评分，避免读取过期的缓存字段 */
export async function loadTechnicianStats(
  prisma: PrismaService,
  technicianIds: number[],
): Promise<Map<number, TechnicianStats>> {
  const stats = new Map<number, TechnicianStats>();
  const ids = [...new Set(technicianIds.filter((id) => Number.isInteger(id) && id > 0))];
  for (const id of ids) stats.set(id, { orderCount: 0, rating: 0 });
  if (!ids.length) return stats;

  const orders = await prisma.order.findMany({
    where: {
      technicianId: { in: ids },
      status: { not: OrderStatus.CANCELLED },
    },
    select: { technicianId: true, mobileData: true },
  });

  const totals = new Map<number, { count: number; sum: number; rated: number }>();
  for (const order of orders) {
    const id = order.technicianId;
    if (!id) continue;
    const entry = totals.get(id) ?? { count: 0, sum: 0, rated: 0 };
    entry.count += 1;
    const rating = reviewRating(order.mobileData);
    if (rating !== null) {
      entry.sum += rating;
      entry.rated += 1;
    }
    totals.set(id, entry);
  }

  for (const id of ids) {
    const entry = totals.get(id);
    stats.set(id, {
      orderCount: entry?.count ?? 0,
      rating: entry && entry.rated ? Math.round((entry.sum / entry.rated) * 10) / 10 : 0,
    });
  }
  return stats;
}

/** 把实时统计写回师傅档案，保持数据库缓存字段与订单一致 */
export async function syncTechnicianStats(prisma: PrismaService, technicianId: number): Promise<void> {
  const stats = await loadTechnicianStats(prisma, [technicianId]);
  const entry = stats.get(technicianId);
  if (!entry) return;
  await prisma.technician.update({
    where: { id: technicianId },
    data: { rating: entry.rating, orderCount: entry.orderCount },
  });
}
