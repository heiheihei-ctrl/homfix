import type { Order, Prisma } from '@prisma/client';
import { document } from '../../mobile/mobile.utils';
import { serviceSkills } from './skills';

type ServiceOrder = Pick<Order, 'mobileData' | 'serviceName' | 'category'>;

function serviceIdOf(order: ServiceOrder): number | undefined {
  const id = Number(document(order.mobileData).serviceId);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export async function orderServiceSkills(
  db: Pick<Prisma.TransactionClient, 'serviceItem'>,
  order: ServiceOrder,
) {
  const serviceId = serviceIdOf(order);
  if (serviceId !== undefined) {
    const item = await db.serviceItem.findUnique({
      where: { id: serviceId },
      select: { mobileData: true },
    });
    return serviceSkills(item?.mobileData);
  }
  const matches = await db.serviceItem.findMany({
    where: { name: order.serviceName, category: order.category },
    select: { mobileData: true },
    take: 2,
  });
  return matches.length === 1 ? serviceSkills(matches[0].mobileData) : [];
}

export async function orderServiceSkillsForList(
  db: Pick<Prisma.TransactionClient, 'serviceItem'>,
  orders: ServiceOrder[],
): Promise<string[][]> {
  if (!orders.length) return [];
  const ids = new Set<number>();
  const legacyNames = new Set<string>();
  for (const order of orders) {
    const id = serviceIdOf(order);
    if (id === undefined) legacyNames.add(order.serviceName);
    else ids.add(id);
  }

  const services = await db.serviceItem.findMany({
    where: { OR: [{ id: { in: [...ids] } }, { name: { in: [...legacyNames] } }] },
    select: { id: true, name: true, category: true, mobileData: true },
  });
  const byId = new Map(services.map((service) => [service.id, serviceSkills(service.mobileData)]));
  const byName = new Map<string, string[]>();
  const legacyKey = (item: { category: string; name: string }) => JSON.stringify([item.category, item.name]);
  for (const service of services) {
    if (!legacyNames.has(service.name)) continue;
    const key = legacyKey(service);
    byName.set(key, byName.has(key) ? [] : byId.get(service.id) ?? []);
  }

  return orders.map((order) => {
    const id = serviceIdOf(order);
    return id === undefined
      ? byName.get(legacyKey({ category: order.category, name: order.serviceName })) ?? []
      : byId.get(id) ?? [];
  });
}
