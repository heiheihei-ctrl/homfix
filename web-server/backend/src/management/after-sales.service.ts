import {
  BadGatewayException, BadRequestException, ConflictException, ForbiddenException,
  Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { type ManagementRecord, type Order, type Prisma, Role } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { type AuthenticatedUser, scopeCity } from '../common/types/authenticated-user';
import { hasVisitSlot, originalTechnician, originalWorker } from '../mobile/after-sales-rework';
import { AssurePayClient, type RefundRequest } from '../mobile/assure-pay-client';
import { pushOrderNotification } from '../mobile/mobile-notification';
import { type Document, document, json, records, text } from '../mobile/mobile.utils';
import { PrismaService } from '../prisma/prisma.service';
import type { HandleAfterSaleDto } from './management.dto';

type DB = Prisma.TransactionClient;
type Ticket = Document & { id: string };
type Receipt = { orderNo: string; receiptNo: string; amount: Prisma.Decimal };

function inScope(user: AuthenticatedUser, order: Order | null, ticket: Document) {
  if (user.role !== Role.branch) return true;
  const center = document(order?.mobileData).centerId;
  return (order?.city ?? ticket.city) === scopeCity(user) &&
    (center != null && user.businessCenterId != null && String(center) === String(user.businessCenterId));
}

// Only a captured gateway checkout with a matching successful finance receipt
// can fund a refund. One application corresponds to one original transaction.
async function capturedReceipts(db: DB, orderNos: string[]) {
  const byOrder = new Map<string, Receipt[]>();
  if (!orderNos.length) return byOrder;
  const checkouts = await db.mobilePaymentCheckout.findMany({
    where: { orderNo: { in: orderNos }, payUnique: { not: null } },
    select: { invoice: true, orderNo: true, amount: true },
  });
  const invoices = new Map(checkouts.map((item) => [item.invoice, item]));
  const payments = await db.payment.findMany({
    where: { receiptNo: { in: [...invoices.keys()] }, status: 'SUCCESS' },
    select: { receiptNo: true, orderNo: true, amount: true },
  });
  for (const payment of payments) {
    const checkout = invoices.get(payment.receiptNo);
    if (checkout?.orderNo !== payment.orderNo || Number(checkout.amount) !== Number(payment.amount)) continue;
    const group = byOrder.get(payment.orderNo) ?? [];
    group.push(payment);
    byOrder.set(payment.orderNo, group);
  }
  return byOrder;
}

function refundable(order: Order, receipts: Receipt[] = []) {
  const refunds = records(document(order.mobileData).afterSaleRefunds);
  return receipts.map(({ receiptNo, amount }) => {
    const spent = refunds.filter((r) => r.invoice === receiptNo)
      .reduce((sum, r) => sum + Math.round(Number(r.amount) * 100), 0);
    return { invoice: receiptNo, available: (Math.round(Number(amount) * 100) - spent) / 100 };
  }).filter((r) => r.available > 0).sort((a, b) => b.available - a.available)[0];
}

function view(row: ManagementRecord): Ticket {
  return { ...document(row.data), id: row.id, createdAt: row.createdAt.toISOString() };
}

async function lockTicket(db: DB, id: string, user?: AuthenticatedUser) {
  const where = { id, module: 'after-sales' };
  const initial = await db.managementRecord.findFirst({ where });
  if (!initial) throw new NotFoundException('售后工单不存在');
  const orderNo = String(document(initial.data).orderNo ?? '');
  // Customer and worker actions acquire locks in this same order.
  if (orderNo) await db.$queryRaw`SELECT id FROM orders WHERE order_no = ${orderNo} FOR UPDATE`;
  await db.$queryRaw`SELECT id FROM management_records WHERE id = ${id} FOR UPDATE`;
  const ticket = await db.managementRecord.findFirst({ where });
  if (!ticket || String(document(ticket.data).orderNo ?? '') !== orderNo) {
    throw new ConflictException('工单已变更，请刷新');
  }
  const order = orderNo ? await db.order.findUnique({ where: { orderNo } }) : null;
  const data = document(ticket.data);
  if (user && !inScope(user, order, data)) throw new NotFoundException('售后工单不存在');
  const mobile = document(order?.mobileData);
  const claim = document(mobile.afterSale);
  return { ticket, data, order, mobile, claim };
}

type LockedTicket = Awaited<ReturnType<typeof lockTicket>>;

async function saveDecision(
  db: DB, current: LockedTicket, patch: Document, note: string, stage: number, actor: string,
) {
  const { ticket, data, order, mobile, claim } = current;
  const done = stage === 8;
  const at = new Date().toISOString();
  const fields = { ...patch, ...(done ? { resolvedAt: at } : {}) };
  if (order && claim.ticketId === ticket.id) {
    if (!['completed', 'after_sale'].includes(String(mobile.state)) || !['PROCESSING', 'COMPLETED'].includes(order.status) ||
        !['PROCESSING', 'OPEN'].includes(String(claim.status))) {
      throw new ConflictException('该订单的售后状态已变更');
    }
    mobile.state = 'completed';
    mobile.afterSale = { ...claim, ...fields, status: done ? 'RESOLVED' : 'PROCESSING' };
    mobile.logs = [{ id: randomUUID(), actor, time: at, text: text(note), type: 'info' }, ...records(mobile.logs)];
    await db.order.update({
      where: { id: order.id },
      data: { status: 'COMPLETED', mobileData: json(mobile) },
    });
    if (order.customerId) {
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${order.customerId} FOR UPDATE`;
      await pushOrderNotification(order.customerId, {
        code: patch.refundStatus === 'REFUNDED' ? 'after_sale_refunded' : 'after_sale_handled',
        title: 'After-sales update', body: note, orderNo: order.orderNo,
        params: { ticketId: ticket.id, decision: patch.decision, amount: patch.amount, refundStatus: patch.refundStatus },
      }, db);
    }
  }
  return view(await db.managementRecord.update({
    where: { id: ticket.id, updatedAt: ticket.updatedAt },
    data: { data: json({
      ...data, ...fields, stage, status: done ? 'DONE' : 'PROCESSING',
      handler: actor, handledAt: at,
      timeline: [...records(data.timeline), { at, node: done ? '已解决' : '审核与处理', note, actor }],
    }) },
  }));
}

@Injectable()
export class AfterSalesService {
  private readonly logger = new Logger(AfterSalesService.name);
  constructor(private readonly prisma: PrismaService, private readonly payments: AssurePayClient) {}

  async list(user: AuthenticatedUser) {
    const tickets = await this.prisma.managementRecord.findMany({
      where: { module: 'after-sales' }, orderBy: { createdAt: 'desc' },
    });
    const orderNos = [...new Set(tickets.map((t) => String(document(t.data).orderNo ?? '')).filter(Boolean))];
    const orders = await this.prisma.order.findMany({ where: { orderNo: { in: orderNos }, city: scopeCity(user) } });
    const byNo = new Map(orders.map((order) => [order.orderNo, order]));
    const receipts = await capturedReceipts(this.prisma, orders.map((order) => order.orderNo));
    const items: Ticket[] = [];
    for (const row of tickets) {
      const item = view(row);
      const order = byNo.get(String(item.orderNo)) ?? null;
      if (user.role === Role.branch && item.orderNo && !order) continue;
      if (!inScope(user, order, item)) continue;
      const mobile = document(order?.mobileData);
      if (order && document(mobile.afterSale).ticketId === row.id) {
        item.technicianName = originalTechnician(order)?.technicianName;
        item.warrantyUntil = mobile.warrantyUntil;
        item.hasVisitSlot = hasVisitSlot(mobile.warrantyUntil);
        item.refundableAmount = refundable(order, receipts.get(order.orderNo))?.available ?? 0;
        item.address ??= order.address;
      }
      items.push(item);
    }
    return { items, total: items.length };
  }

  async handle(id: string, input: HandleAfterSaleDto, user: AuthenticatedUser) {
    const { decision, amount } = input;
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (decision === 'DECLINE' && (!reason || reason.length > 1000)) {
      throw new BadRequestException('请填写不予处理原因，最多 1000 字');
    }
    if (decision === 'COMPENSATE') {
      if (user.role === Role.staff) throw new ForbiddenException('无退款权限');
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 ||
          Number(amount.toFixed(2)) !== amount) throw new BadRequestException('请输入有效的赔偿金额');
      this.payments.ensureConfigured();
    }
    const result = await this.prisma.$transaction(async (db) => {
      const current = await lockTicket(db, id, user);
      const { data, order, mobile, claim } = current;
      if (data.cancelled || !['OPEN', 'PROCESSING'].includes(String(data.status ?? 'OPEN'))) {
        throw new ConflictException('该售后已结束');
      }
      if (input.syncRefundId) {
        if (data.decision === 'COMPENSATE' && data.refundStatus === 'PENDING' &&
            decision === 'COMPENSATE' && data.amount === amount && claim.ticketId === id &&
            data.refundId === input.syncRefundId && claim.refundId === input.syncRefundId) {
          return view(current.ticket);
        }
        throw new ConflictException('退款状态已变更，请刷新');
      }
      if (data.decision && !(data.decision === 'COMPENSATE' && data.refundStatus === 'FAILED')) {
        throw new ConflictException('该工单已有处理方案');
      }
      const reset = { amount: undefined, refundStatus: undefined, refundId: undefined,
        invoice: undefined, applyNo: undefined };
      if (decision === 'DECLINE') {
        return saveDecision(db, current, { ...reset, decision, decisionReason: reason },
          '不予处理：' + reason, 8, user.username);
      }
      if (!order || claim.ticketId !== id || !order.customerId) {
        throw new BadRequestException('请核对客户提交的售后工单与原订单的关联');
      }
      if (decision === 'REWORK') {
        if (!hasVisitSlot(mobile.warrantyUntil)) throw new BadRequestException('质保期内已无可预约的上门时段');
        const { technician } = await originalWorker(db, order);
        return saveDecision(db, current, { ...reset, decision, ...technician, reworkStatus: 'AWAITING_APPOINTMENT' },
          '已安排原技师返修，请在质保期内选择上门时间', 2, user.username);
      }
      if (decision !== 'COMPENSATE' || !amount) throw new BadRequestException('请选择处理方式');
      if (data.refundId !== input.previousRefundId) throw new ConflictException('退款申请已变更，请刷新');
      const receipts = await capturedReceipts(db, [order.orderNo]);
      const source = refundable(order, receipts.get(order.orderNo));
      if (!source || source.available < amount) throw new BadRequestException('赔偿金额超出原付款单可退余额');
      // Commit the reservation before contacting the gateway. A timeout or
      // process restart must reuse this same refund number, never a new one.
      const refundId = 'RF-' + randomBytes(15).toString('hex').slice(0, 29);
      return saveDecision(db, current, {
        decision, invoice: source.invoice, refundId, amount, refundStatus: 'PENDING',
      }, `红包赔偿 RM ${amount.toFixed(2)}，原路退款处理中`, 6, user.username);
    });
    return decision === 'COMPENSATE' ? this.syncRefund(result) : result;
  }

  private async syncRefund(ticket: Ticket) {
    const request: RefundRequest = {
      invoice: String(ticket.invoice), refundId: String(ticket.refundId),
      amount: Number(ticket.amount), applyNo: ticket.applyNo ? String(ticket.applyNo) : undefined,
    };
    let result: Awaited<ReturnType<AssurePayClient['refund']>>;
    try {
      result = await this.payments.refund(request);
    } catch {
      // Network failures are ambiguous. Retain the reservation and allow
      // reconciliation with the same idempotency key from the detail dialog.
      this.logger.warn(`Refund ${request.refundId} needs reconciliation`);
      return { ...ticket, refundNeedsSync: true };
    }
    return this.prisma.$transaction(async (db) => {
      const current = await lockTicket(db, ticket.id);
      const { data, order, mobile, claim } = current;
      if (data.refundId !== request.refundId || data.refundStatus !== 'PENDING') return view(current.ticket);
      if (!order || claim.ticketId !== ticket.id || claim.refundId !== request.refundId ||
          data.amount !== request.amount || data.invoice !== request.invoice ||
          (data.applyNo && data.applyNo !== result.applyNo)) {
        throw new ConflictException('退款申请已变更，请核对原单');
      }
      if (result.refundStatus === 'PENDING') {
        if (data.applyNo === result.applyNo) return view(current.ticket);
        return view(await db.managementRecord.update({
          where: { id: ticket.id }, data: { data: json({ ...data, applyNo: result.applyNo }) },
        }));
      }
      const refunded = result.refundStatus === 'REFUNDED';
      if (refunded) {
        const original = await db.payment.findUnique({ where: { receiptNo: request.invoice } });
        if (!original || original.status !== 'SUCCESS' || original.orderNo !== order.orderNo) {
          throw new ConflictException('原付款单已变更，请核对退款');
        }
        const paidAt = new Date();
        await db.payment.create({ data: {
          receiptNo: request.refundId, orderNo: order.orderNo, customerName: order.customerName,
          method: original.method, amount: request.amount, status: 'REFUNDED', paidAt,
        } });
        mobile.afterSaleRefunds = [...records(mobile.afterSaleRefunds), {
          ...request, applyNo: result.applyNo, ticketId: ticket.id, refundedAt: paidAt.toISOString(),
        }];
      }
      return saveDecision(db, current, { decision: 'COMPENSATE', amount: request.amount, ...result },
        refunded ? `红包赔偿 RM ${request.amount.toFixed(2)} 已原路退回` : '原路退款未成功，请重新处理',
        refunded ? 8 : 6, String(data.handler));
    });
  }

  async confirmRefund(body: Document) {
    // The callback signature covers invoice and payment reference, but not
    // refundAmount or eventType. Only a merchant API lookup can settle funds.
    const notification = this.payments.verifyRefund(body);
    const checkout = await this.prisma.mobilePaymentCheckout.findUnique({
      where: { invoice: notification.invoiceNo }, include: { order: true },
    });
    if (!checkout?.payUnique || notification.payUnique === checkout.payUnique) {
      throw new BadRequestException('Invalid original payment.');
    }
    const mobile = document(checkout.order.mobileData);
    const claim = document(mobile.afterSale);
    if (claim.invoice === checkout.invoice && claim.refundStatus === 'PENDING') {
      const ticket = await this.prisma.managementRecord.findFirst({
        where: { id: String(claim.ticketId), module: 'after-sales' },
      });
      if (!ticket || document(ticket.data).refundId !== claim.refundId) {
        throw new ConflictException('Refund ticket not found.');
      }
      const result = await this.syncRefund(view(ticket));
      if (result.refundStatus !== 'REFUNDED') throw new BadGatewayException('Refund awaiting verification.');
    } else if (!records(mobile.afterSaleRefunds).some((r) => r.invoice === checkout.invoice)) {
      throw new BadRequestException('No matching refund application.');
    }
    return { code: 0, message: 'ok' };
  }
}
