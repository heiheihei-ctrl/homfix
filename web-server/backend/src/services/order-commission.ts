import { BadRequestException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { repairVisitFeeWaived } from '../mobile/mobile-cancellation';
import { document } from '../mobile/mobile.utils';
import { computeServiceSplit, readCommission, type ServiceSplit } from './service-commission';

type CommissionOrder = Pick<Order, 'serviceName' | 'managerDispatch' | 'projectManagerId'> & {
  mobileData: unknown; taskData: unknown; amount: unknown;
};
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
    return computeServiceSplit(commission, Number(order.amount), laborFee, Number.isFinite(visitFee) ? visitFee : 0,
      order.managerDispatch);
  };
}

export function validateOrderSplit(split: ServiceSplit): void {
  if (split.platformAmount < 0 || split.centerAmount < 0 || split.centerRatio < -Number.EPSILON) {
    throw new BadRequestException('服务分账金额超过订单总额，请检查服务分账配置');
  }
}

export async function snapshotOrderCommission(prisma: ServiceReader, order: CommissionOrder) {
  const details = document(order.mobileData);
  if (order.managerDispatch && details.commissionRule) {
    if (!order.projectManagerId) throw new BadRequestException('请先指定项目经理');
    const commission = readCommission(details.commissionRule);
    const taskQuote = document(document(order.taskData).quote);
    const labor = Number(taskQuote.laborFee ?? commission.laborFee);
    const visit = Number(taskQuote.visitFee ?? 0);
    const split = computeServiceSplit(commission, Number(order.amount),
      Number.isFinite(labor) ? labor : commission.laborFee, Number.isFinite(visit) ? visit : 0, true);
    validateOrderSplit(split);
    return split;
  }
  const readSplit = await orderCommissionReader(prisma);
  const split = readSplit(order);
  validateOrderSplit(split);
  return split;
}
