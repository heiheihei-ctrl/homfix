import { OrderStatus, type Prisma } from '@prisma/client';
import { personReview, personReviewScope } from '../mobile/order-reviews';

export interface TechnicianStats {
  /** 累计接单数（不含已取消订单） */
  orderCount: number;
  /** 客户评价平均分，暂无评价时为 0 */
  rating: number;
}


/** 按订单数据实时统计师傅的接单数与评分，避免读取过期的缓存字段 */
export async function loadTechnicianStats(
  prisma: Prisma.TransactionClient,
  technicianIds: number[],
): Promise<Map<number, TechnicianStats>> {
  const stats = new Map<number, TechnicianStats>();
  const ids = [...new Set(technicianIds.filter((id) => Number.isInteger(id) && id > 0))];
  for (const id of ids) stats.set(id, { orderCount: 0, rating: 0 });
  if (!ids.length) return stats;

  const orders = await prisma.order.findMany({
    where: {
      OR: [{ technicianId: { in: ids } }, ...ids.map(personReviewScope)],
      status: { not: OrderStatus.CANCELLED },
    },
    select: { technicianId: true, mobileData: true },
  });

  const totals = new Map<number, { count: number; sum: number; rated: number }>();
  for (const order of orders) {
    for (const id of ids) {
      const primary = order.technicianId === id;
      const review = personReview(order.mobileData, id, primary);
      if (!primary && !review) continue;
      const entry = totals.get(id) ?? { count: 0, sum: 0, rated: 0 };
      entry.count += 1;
      if (review) {
        entry.sum += review.rating;
        entry.rated += 1;
      }
      totals.set(id, entry);
    }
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
export async function syncTechnicianStats(prisma: Prisma.TransactionClient, technicianId: number): Promise<void> {
  const stats = await loadTechnicianStats(prisma, [technicianId]);
  const entry = stats.get(technicianId);
  if (!entry) return;
  // 历史订单可能仍引用已删除的师傅，允许更新零条档案。
  await prisma.technician.updateMany({
    where: { id: technicianId },
    data: { rating: entry.rating, orderCount: entry.orderCount },
  });
}
