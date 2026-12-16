import type { Order, Prisma } from '@prisma/client';
import { MALAYSIA_NATIONWIDE } from './mobile-service-coverage';
import { document, text } from './mobile.utils';

// Legacy order snapshots may predate the catalog's English fields.
export const legacyServiceEnglish: Readonly<Record<string, string>> = {
  灯具电路: 'Lighting and electrical circuits',
  地暖清洗: 'Underfloor heating cleaning',
  厨房翻新: 'Kitchen renovation',
  空调清洗保养: 'Air conditioner cleaning and maintenance',
  龙头阀门: 'Faucets and valves',
  瓷砖地板: 'Tiles and flooring',
  卫生间翻新: 'Bathroom renovation',
  水管漏水维修: 'Water pipe leak repair',
  局部改造: 'Partial renovation',
  家电维修: 'Appliance repair',
  电路检修: 'Electrical inspection and repair',
  全屋深度保洁: 'Whole-home deep cleaning',
  空调安装: 'Air conditioner installation',
};

type ServiceOrder = Pick<Order, 'id' | 'category' | 'serviceName' | 'mobileData'>;
const catalogId = (order: ServiceOrder) => {
  const id = Number(document(order.mobileData).serviceId);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
};

export async function workerServiceNames(db: Pick<Prisma.TransactionClient, 'serviceItem'>, orders: ServiceOrder[]) {
  if (!orders.length) return new Map<number, ReturnType<typeof text>>();
  const ids = [...new Set(orders.map(catalogId).filter(Boolean))];
  const names = [...new Set(orders.map((order) => order.serviceName))];
  const items = await db.serviceItem.findMany({
    where: { OR: [{ id: { in: ids } }, { name: { in: names } }] },
    select: { id: true, name: true, category: true, mobileData: true },
  });
  return new Map(orders.map((order) => {
    const matches = items.filter((item) => item.name === order.serviceName && item.category === order.category);
    const item = items.find((candidate) => candidate.id === catalogId(order)) ??
      (matches.length === 1 ? matches[0] : undefined);
    const data = document(item?.mobileData);
    const translations = document(document(data.localizedContent).name);
    const saved = document(data.name);
    const en = [translations.en, saved.en].find((value): value is string =>
      typeof value === 'string' && Boolean(value.trim()) && !/\p{Script=Han}/u.test(value));
    return [order.id, {
      ...text(order.serviceName),
      en: en?.trim() ?? legacyServiceEnglish[order.serviceName] ??
        (/\p{Script=Han}/u.test(order.serviceName) ? 'Service job' : order.serviceName),
    }];
  }));
}

export function workerCity(city: string) {
  if (city === MALAYSIA_NATIONWIDE) {
    return { ...text(city), en: 'Malaysia (nationwide)', ms: 'Seluruh Malaysia' };
  }
  const english: Record<string, string> = { 深圳: 'Shenzhen', 深圳市: 'Shenzhen', 吉隆坡: 'Kuala Lumpur', 吉隆坡市: 'Kuala Lumpur' };
  return { ...text(city), en: english[city] ?? (/\p{Script=Han}/u.test(city) ? '' : city) };
}
