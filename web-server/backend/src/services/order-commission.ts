import { BadRequestException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { repairVisitFeeWaived } from '../mobile/mobile-cancellation';
import { document } from '../mobile/mobile.utils';
import { computeServiceSplit, readCommission, type ServiceSplit } from './service-commission';

type CommissionOrder = Pick<Order, 'serviceName'> & { mobileData: unknown; taskData: unknown; amount: unknown };
type ServiceReader = Pick<Prisma.TransactionClient, 'serviceItem'>;

export async function orderCommissionReader(prisma: ServiceReader) {
  const services = await prisma.serviceItem.findMany({
    select: { id: true, name: true, mobileData: true },
    orderBy: { id: 'asc' },
  });
  const byId = new Map(services.map((service) => [service.id, service]));
  const byName = new Map(services.map((service) => [service.name, service]));

  return (order: CommissionOrder): ServiceSplit => {
    const details = document(order.mobileData);
    const snapshot = document(details.serviceSplit);
    if (typeof snapshot.orderTotal === 'number') return snapshot as unknown as ServiceSplit;

    const serviceId = Number(details.serviceId);
    const service = byId.get(serviceId) ?? byName.get(order.serviceName);
    const commission = readCommission(service?.mobileData);
    const task = document(order.taskData);
    const taskQuote = document(task.quote);
    const repairQuote = document(details.repairQuote);
    const quotedLabor = Number(taskQuote.laborFee ?? repairQuote.laborFee ?? 0);
    const laborFee = commission.laborFee || (Number.isFinite(quotedLabor) ? quotedLabor : 0);
    const visitFee = repairVisitFeeWaived(details, task)
      ? 0
      : Number(taskQuote.visitFee ?? repairQuote.visitFee ?? 0);
    return computeServiceSplit(commission, Number(order.amount), laborFee, Number.isFinite(visitFee) ? visitFee : 0);
  };
}

export function validateOrderSplit(split: ServiceSplit): void {
  if (split.platformAmount < 0 || split.centerAmount < 0 || split.centerRatio < -Number.EPSILON) {
    throw new BadRequestException('服务分账金额超过订单总额，请检查服务分账配置');
  }
}

export async function snapshotOrderCommission(prisma: ServiceReader, order: CommissionOrder) {
  const readSplit = await orderCommissionReader(prisma);
  const split = readSplit(order);
  validateOrderSplit(split);
  return split;
}
