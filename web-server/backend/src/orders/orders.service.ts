import { eligibleWorker } from '../mobile/worker-eligibility';
import { randomUUID } from 'node:crypto';
import { document, json, records, strings, text, type Document } from '../mobile/mobile.utils';
import { androidPushConfigured } from '../mobile/mobile-android-push';
import { pushOrderNotification } from '../mobile/mobile-notification';
import { mobileOrderState } from '../mobile/mobile-order-state';
import { applyAfterSalesStatus } from '../mobile/after-sales-status';
import { reviewUnableOrder } from '../mobile/mobile-order-deadlines';
import { isMembershipCardRedemption, reverseMembershipCardRedemption } from '../mobile/membership-card-ledger';
import { quotePaymentSchedule, quotePricing, refreshCouponValidity } from '../mobile/mobile-quote-pricing';
import { archiveSurvey, constructionAssignments, orderForWorker, serviceTeamIds } from '../mobile/construction-team';
import { storeImageDataUrl } from '../mobile/mobile-uploads';
import { clearArrival } from '../mobile/mobile-arrival';
import { reworkTask } from '../mobile/worker-rework';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma, TechnicianStatus, type Order } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MANAGER_ROLES } from '../technicians/worker-roles';
import { syncTechnicianStats } from '../technicians/technician-stats';
import { skipTake, toPage, type PageResult } from '../common/dto/pagination.dto';
import { decimalToNumber } from '../common/utils/number';
import { serviceSkills, skillMatched } from '../common/utils/skills';
import type { ReassignOrderDto, WorkerExceptionDto, AssignOrderDto, QueryOrderDto, UpdateOrderStatusDto } from './dto/order.dto';

export type OrderView = Omit<Order, 'amount'> & {
  amount: number;
  /** 该服务项目要求的技能（派单时须匹配全部技能） */
  requiredSkills: string[];
  canDispatchConstruction: boolean;
  quotePreview?: {
    discount: number;
    payable: number;
    payments: ReturnType<typeof quotePaymentSchedule>;
  };
};

function recordCenterAction(details: Document, actor: string, label: string) {
  details.logs = [{
    id: randomUUID(),
    time: new Date().toISOString(),
    actor,
    source: 'management',
    text: text(label),
    type: 'info',
  }, ...records(details.logs)];
}

const PENDING_ORDER_REVIEW: Prisma.OrderWhereInput = {
  OR: [
    { status: OrderStatus.PROCESSING, mobileData: { path: ['unableReview', 'status'], equals: 'pending' } },
    { status: OrderStatus.CANCELLED, mobileData: { path: ['refundRequest', 'status'], equals: 'pending' } },
  ],
};

type OrderSummary = Record<OrderStatus | 'ALL' | 'PENDING_REVIEW', number>;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QueryOrderDto, scope: Prisma.OrderWhereInput = {}): Promise<PageResult<OrderView>> {
    const where: Prisma.OrderWhereInput = {
      status: query.status,
      AND: query.review === 'pending' ? PENDING_ORDER_REVIEW : undefined,
      city: query.city,
      ...scope,
      OR: query.keyword
        ? [
            { orderNo: { contains: query.keyword, mode: 'insensitive' } },
            { customerName: { contains: query.keyword, mode: 'insensitive' } },
            { phone: { contains: query.keyword } },
            { serviceName: { contains: query.keyword, mode: 'insensitive' } },
          ]
        : undefined,
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(query) }),
      this.prisma.order.count({ where }),
    ]);

    // 一次取出服务项目的技能要求，避免逐单查询
    const services = await this.prisma.serviceItem.findMany({
      select: { id: true, name: true, mobileData: true },
    });
    const skillsById = new Map(services.map((item) => [String(item.id), serviceSkills(item.mobileData)]));
    const skillsByName = new Map(services.map((item) => [item.name, serviceSkills(item.mobileData)]));
    const requiredSkills = (order: Order): string[] => {
      const details = (order.mobileData ?? {}) as Record<string, unknown>;
      const serviceId = Number(details.serviceId);
      if (Number.isFinite(serviceId) && serviceId > 0) {
        const matched = skillsById.get(String(serviceId));
        if (matched) return matched;
      }
      return skillsByName.get(order.serviceName) ?? [];
    };

    const resolvedOrders = await this.withAfterSalesStatus(rows);
    return toPage(
      resolvedOrders.map((order) => toView(order, requiredSkills(order))),
      total,
      query,
    );
  }

  /** 各状态数量，用于 Tab 徽标 */
  async summary(scope: Prisma.OrderWhereInput = {}): Promise<OrderSummary> {
    const where = scope;
    const statusGroups = this.prisma.order.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    });
    const [groups, pendingReview] = await this.prisma.$transaction([
      statusGroups,
      this.prisma.order.count({ where: { ...where, AND: PENDING_ORDER_REVIEW } }),
    ]);
    const result: OrderSummary = {
      AWAITING_PAYMENT: 0,
      PENDING_REVIEW: pendingReview,
      ALL: 0,
      PENDING: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const group of groups) {
      result[group.status] = group._count._all;
      result.ALL += group._count._all;
    }
    return result;
  }

  async detail(id: number, scope: Prisma.OrderWhereInput = {}): Promise<OrderView> {
    const order = await this.prisma.order.findFirst({ where: { id, ...scope } });
    if (!order) {
      throw new NotFoundException('订单不存在');
    }
    const [resolvedOrder] = await this.withAfterSalesStatus([order]);
    const view = toView(resolvedOrder, await this.requiredSkillsOf(order));
    const quote = document(order.taskData).quote;
    const details = document(order.mobileData);
    if (mobileOrderState(order) === 'repair_quote' && quote && details.cancellationFeePending !== true) {
      const customer = order.customerId ? await this.prisma.mobileAccount.findUnique({
        where: { id: order.customerId },
        select: { state: true },
      }) : null;
      const accountState = await refreshCouponValidity(this.prisma, document(customer?.state));
      const { discount, payable } = quotePricing(document(quote), details, accountState);
      view.quotePreview = { discount, payable, payments: quotePaymentSchedule(details, payable) };
    }
    return view;
  }

  private async withAfterSalesStatus(orders: Order[]): Promise<Order[]> {
    const ticketId = (order: Order) => {
      const mobile = document(order.mobileData);
      return mobile.state === 'after_sale' ? String(document(mobile.afterSale).ticketId ?? '') : '';
    };
    const ids = [...new Set(orders.map(ticketId).filter(Boolean))];
    if (!ids.length) return orders;
    const tickets = await this.prisma.managementRecord.findMany({
      where: { module: 'after-sales', id: { in: ids } },
      select: { id: true, data: true },
    });
    const byId = new Map(tickets.map((ticket) => [ticket.id, document(ticket.data)]));
    return orders.map((order) => {
      const id = ticketId(order);
      const ticket = byId.get(id);
      if (!ticket || ticket.orderNo !== order.orderNo) return order;
      const patch = applyAfterSalesStatus(order, id, ticket.status);
      return patch ? { ...order, ...patch, mobileData: patch.mobileData as Prisma.JsonValue } : order;
    });
  }

  async updateStatus(
    id: number,
    dto: UpdateOrderStatusDto,
    scope: Prisma.OrderWhereInput = {},
    actor = '业务中心',
  ): Promise<OrderView> {
    const order = await this.detail(id, scope);
    if (dto.status !== OrderStatus.CANCELLED) throw new BadRequestException('请通过派单或客户验收流程变更订单状态。');
    const updated = await this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const current = await db.order.findFirst({ where: { id, ...scope } });
      if (!current) throw new NotFoundException('订单不存在');
      const details = document(current.mobileData);
      if (isMembershipCardRedemption(current)) Object.assign(details, await reverseMembershipCardRedemption(db, current));
      const task = document(current.taskData);
      if (!['PENDING', 'PROCESSING'].includes(current.status) || details.cancellationFeePending ||
          details.state === 'after_sale' || details.acceptedAt || document(details.unableReview).status === 'pending') {
        throw new BadRequestException('当前阶段不能直接取消。');
      }
      if (records(details.payments).some(line => line.status === 'paid' && Number(line.amount) > 0) ||
          await db.payment.findFirst({ where: { orderNo: current.orderNo, status: { in: ['SUCCESS', 'PENDING'] } } }) ||
          await db.mobilePaymentCheckout.findFirst({ where: { orderNo: current.orderNo, payUnique: null } })) {
        throw new BadRequestException('订单已有收款或正在支付，不能直接取消。');
      }
      const team = serviceTeamIds(current);
      await clearArrival(db, current);
      const assignments = constructionAssignments(task);
      for (const member of Object.values(assignments)) {
        if (member.status === 'rejected') continue;
        await clearArrival(db, { ...current, taskData: member as Prisma.JsonObject });
        member.status = 'cancelled';
      }
      task.status = 'cancelled';
      details.state = 'cancelled';
      details.cancelledAt = new Date().toISOString();
      details.payments = records(details.payments).map(line =>
        ['scheduled', 'pending'].includes(String(line.status)) ? { ...line, status: 'skipped' } : line);
      recordCenterAction(details, actor, '取消订单');
      const saved = await db.order.update({
        where: { id }, data: { status: 'CANCELLED', mobileData: json(details), taskData: json(task) },
      });
      for (const technicianId of team) await syncTechnicianStats(db, technicianId);
      return saved;
    });
    return toView(updated, order.requiredSkills);
  }

  async approveCheckin(id: number, dto: WorkerExceptionDto, scope: Prisma.OrderWhereInput, actor: string) {
    return this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await db.order.findFirst({ where: { id, ...scope } });
      const assigned = order && orderForWorker(order, dto.technicianId);
      if (!order || !assigned) throw new NotFoundException('任务不存在');
      const rework = reworkTask(order, [], dto.technicianId);
      const task = rework ?? document(assigned.taskData);
      if (!dto.reason.trim() || (!rework && order.status !== 'PROCESSING') ||
          task.status !== 'doing' || task.checkin) throw new BadRequestException('请确认任务待打卡并填写报备原因。');
      const details = document(order.mobileData);
      const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
      details.checkinApprovals = {
        ...document(details.checkinApprovals),
        [dto.technicianId]: { actor, reason: dto.reason.trim(), taskId: rework?.id ?? String(id), expiresAt },
      };
      recordCenterAction(details, actor, `批准 #${dto.technicianId} 例外打卡（15 分钟内一次）：${dto.reason.trim()}`);
      await db.order.update({ where: { id }, data: { mobileData: json(details) } });
      return { expiresAt };
    });
  }

  async reassign(id: number, dto: ReassignOrderDto, scope: Prisma.OrderWhereInput, actor: string, managerId?: number) {
    return this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await db.order.findFirst({ where: { id, ...scope } });
      if (order?.managerDispatch && order.projectManagerId !== managerId) {
        throw new BadRequestException('该局改订单由项目经理改派');
      }
      const previous = order && orderForWorker(order, dto.technicianId);
      if (!order || !previous) throw new NotFoundException('任务不存在');
      const details = document(order.mobileData);
      const task = document(order.taskData);
      const prior = document(previous.taskData);
      if (!dto.reason.trim() || order.status !== 'PROCESSING' || orderForWorker(order, dto.replacementId) ||
          !['todo', 'doing'].includes(String(prior.status ?? 'todo')) || details.acceptedAt ||
          details.cancellationFeePending || document(details.unableReview).status === 'pending' ||
          !['repair_pending', 'repair_dispatched', 'repairing', 'construction', 'rectification', 'design_confirm']
            .includes(String(mobileOrderState(order)))) {
        throw new BadRequestException('仅支持改派在途任务，请选择其他人员并填写原因。');
      }
      assertNotOrderProjectManager(order, [dto.replacementId]);
      assertManagerAccepted(order);
      const worker = await eligibleWorker(db, order, dto.replacementId);
      await clearArrival(db, previous);
      const team = constructionAssignments(task);
      const next: Document = {
        ...prior, status: 'todo', checkin: undefined, assigneeId: undefined,
        assigneeName: undefined, additions: details.additions,
      };
      if (team[dto.technicianId]) {
        delete team[dto.technicianId];
        team[worker.id] = { ...next, assigneeId: worker.id, assigneeName: worker.name };
      }
      if (prior.checkin) details.surveyCheckinAt ??= document(prior.checkin).at;
      delete document(details.checkinApprovals)[dto.technicianId];
      recordCenterAction(details, actor, `由 #${dto.technicianId} 改派给 ${worker.name} (#${worker.id})：${dto.reason.trim()}`);
      const updated = await db.order.update({ where: { id }, data: {
        ...(order.technicianId === dto.technicianId ? { technicianId: worker.id, technicianName: worker.name } : {}),
        taskData: json(Object.keys(team).length ? task : next), mobileData: json(details),
      } });
      await this.notifyAssignedWorker(db, worker.id, updated);
      for (const workerId of [dto.technicianId, worker.id]) await syncTechnicianStats(db, workerId);
      return toView(updated);
    });
  }

  /** 派单：指派师傅并进入服务中 */
  async assignProjectManager(id: number, projectManagerId: number, scope: Prisma.OrderWhereInput, actor: string): Promise<OrderView> {
    return this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await db.order.findFirst({ where: { id, ...scope } });
      if (!order) throw new NotFoundException('订单不存在');
      if (!order.managerDispatch || document(order.mobileData).type !== 'renovation' ||
          order.status === 'COMPLETED' || order.status === 'CANCELLED') {
        throw new BadRequestException('仅新局改进行中订单可指定项目经理');
      }
      const manager = await db.technician.findFirst({ where: {
        id: projectManagerId, status: TechnicianStatus.AVAILABLE,
        role: { in: MANAGER_ROLES },
      } });
      if (!manager) throw new BadRequestException('请选择可用的项目经理');
      const details = document(order.mobileData);
      if (order.projectManagerId === manager.id && details.managerInvitation === 'pending') return toView(order);
      details.managerInvitation = 'pending';
      recordCenterAction(details, actor, `邀请项目经理 ${manager.name}，等待确认`);
      const saved = await db.order.update({ where: { id }, data: {
        projectManagerId: manager.id, mobileData: json(details),
      } });
      const account = await db.mobileAccount.findUnique({ where: { technicianId: manager.id } });
      if (account?.kind === 'worker' && !account.blocked) await pushOrderNotification(account.id, {
        code: 'project_manager_assigned', orderNo: order.orderNo,
        title: 'New renovation order', body: order.serviceName,
      }, db);
      return toView(saved);
    });
  }

  async respondToManagerInvitation(id: number, managerId: number, actor: string, accepted: boolean) {
    return this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await db.order.findFirst({ where: { id, managerDispatch: true, projectManagerId: managerId } });
      if (!order || ['COMPLETED', 'CANCELLED'].includes(order.status)) throw new NotFoundException('订单不存在');
      const details = document(order.mobileData);
      if (details.managerInvitation !== 'pending') throw new BadRequestException('该邀请已处理');
      details.managerInvitation = accepted ? 'accepted' : 'declined';
      recordCenterAction(details, actor, accepted ? '项目经理接受订单邀请' : '项目经理拒绝订单邀请');
      await db.order.update({ where: { id }, data: {
        projectManagerId: accepted ? managerId : null, mobileData: json(details),
      } });
      return { accepted };
    });
  }

  async withdrawManagerAssignment(id: number, technicianId: number, managerId: number, actor: string): Promise<OrderView> {
    return this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await db.order.findFirst({ where: { id, managerDispatch: true, projectManagerId: managerId } });
      if (!order || !['PENDING', 'PROCESSING'].includes(order.status)) throw new NotFoundException('任务不存在');
      assertManagerAccepted(order);
      const task = document(order.taskData);
      const team = constructionAssignments(task);
      const current = orderForWorker(order, technicianId);
      if (!current || !['todo', 'doing'].includes(String(document(current.taskData).status))) {
        throw new BadRequestException('当前任务不可撤回');
      }
      await clearArrival(db, current);
      if (Object.keys(team).length) delete team[technicianId];
      const remainingIds = Object.keys(team).filter(key => team[key].status !== 'rejected');
      const nextId = remainingIds.length ? Number(remainingIds[0]) : null;
      const details = document(order.mobileData);
      recordCenterAction(details, actor, `撤回 #${technicianId} 的当前阶段任务`);
      const assigned = await db.order.update({ where: { id }, data: {
        technicianId: Object.keys(team).length ? nextId : null,
        technicianName: Object.keys(team).length ? (nextId ? String(team[nextId].assigneeName) : null) : null,
        status: remainingIds.length ? 'PROCESSING' : 'PENDING',
        taskData: json(Object.keys(constructionAssignments(task)).length || task.phase === 'construction'
          ? { ...task, constructionAssignments: team, status: remainingIds.length ? task.status : 'todo' }
          : { ...task, status: 'todo' }),
        mobileData: json(details),
      } });
      return toView(assigned);
    });
  }

  async assign(
    id: number,
    dto: AssignOrderDto,
    scope: Prisma.OrderWhereInput = {},
    actor = '业务中心',
    managerId?: number,
  ): Promise<OrderView> {
    const order = await this.detail(id, scope);
    if (order.managerDispatch && (managerId == null || managerId !== order.projectManagerId)) {
      throw new BadRequestException('该局改订单由项目经理派单');
    }
    const state = mobileOrderState(order);
    if (isRenovationConstruction(order) || (document(order.mobileData).type === 'renovation' &&
        (state === 'construction' || state === 'material_confirm'))) {
      const ids = dto.technicianIds ?? (dto.technicianId ? [dto.technicianId] : []);
      return this.assignConstruction(order, ids, actor, scope);
    }
    if (dto.technicianIds) throw new BadRequestException('只有局改施工任务支持多人派单。');
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('只有待派单的订单可以派单');
    }
    const details = document(order.mobileData);
    const task = document(order.taskData);
    const isDesign = task.phase === 'design';
    if (state === 'material_confirm') {
      throw new BadRequestException('请完成材料验收和二期付款后再派施工任务。');
    }
    if (isDesign && (details.contractSigned !== true || strings(details.designFiles).length > 0)) {
      throw new BadRequestException('当前订单无需派设计师。');
    }
    const requiredSkills = isDesign ? [] : order.requiredSkills;
    if (dto.technicianId == null && !dto.technicianName) {
      throw new BadRequestException('请选择要派单的技师或设计师');
    }
    const candidates = await this.prisma.technician.findMany({
      where: {
        ...(dto.technicianId != null ? { id: dto.technicianId } : { name: dto.technicianName }),
        city: order.city,
        role: { in: isDesign ? ['DESIGNER', 'BOTH', 'DESIGNER_PM', 'ALL'] : ['TECHNICIAN', 'BOTH', 'TECHNICIAN_PM', 'ALL'] },
        status: TechnicianStatus.AVAILABLE,
      },
    });
    if (!candidates.length) throw new BadRequestException('请选择订单所在城市的可接单师傅');
    const eligible = candidates.filter((candidate) => skillMatched(candidate.skills, requiredSkills));
    if (eligible.length === 0) {
      throw new BadRequestException(
        `${candidates[0].name} 不具备该服务所需技能（${requiredSkills.join('、')}），请改派有对应技能的技师或设计师`,
      );
    }
    if (eligible.length > 1) {
      throw new BadRequestException('存在同名可接单人员，请刷新页面后重新选择');
    }
    const [candidate] = eligible;
    const updated = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const current = await transaction.order.findFirstOrThrow({ where: { id, ...scope } });
      assertManagerAccepted(current);
      if (current.status !== OrderStatus.PENDING || mobileOrderState(current) === 'material_confirm' ||
          document(current.taskData).phase !== task.phase ||
          (isDesign && strings(document(current.mobileData).designFiles).length)) {
        throw new BadRequestException('订单阶段已更新，请刷新后再派单。');
      }
      const details = document(current.mobileData);
      assertNotOrderProjectManager(current, [candidate.id]);
      const technician = await eligibleWorker(transaction, current, candidate.id);
      const phase = isDesign ? '设计' : task.phase === 'construction' ? '施工' : '勘测';
      recordCenterAction(details, actor, `派发${phase}任务给 ${technician.name}`);
      const assigned = await transaction.order.update({
        where: { id },
        data: {
          mobileData: json(details),
          technicianName: technician.name,
          technicianId: technician.id,
          taskData: json({ ...document(current.taskData), status: 'todo' }),
          status: OrderStatus.PROCESSING,
        },
      });
      await this.notifyAssignedWorker(transaction, technician.id, assigned);
      return assigned;
    });
    await syncTechnicianStats(this.prisma, candidate.id);
    return toView(updated, requiredSkills);
  }

  private async assignConstruction(order: OrderView, ids: number[], actor: string, scope: Prisma.OrderWhereInput): Promise<OrderView> {
    if (!ids.length) throw new BadRequestException('请选择施工技师。');
    const updated = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`;
      const current = await transaction.order.findFirstOrThrow({ where: { id: order.id, ...scope } });
      assertManagerAccepted(current);
      const details = document(current.mobileData);
      const previousTask = document(current.taskData);
      const task = previousTask.phase === 'construction'
        ? previousTask
        : {
            phase: 'construction',
            status: 'todo',
            quote: previousTask.quote,
            repairDays: previousTask.repairDays ?? 1,
            materialSelection: previousTask.materialSelection,
            designFiles: previousTask.designFiles,
            surveyArchive: archiveSurvey(previousTask, current.technicianId),
            designArchive: previousTask.phase === 'design' ? previousTask : undefined,
          };
      if (current.city !== order.city || !canDispatchConstruction(current)) {
        throw new BadRequestException('当前订单不可派发施工任务，请刷新后重试。');
      }
      details.state = 'construction';
      const assignments = constructionAssignments(task);
      if (!Object.keys(assignments).length && current.technicianId && current.status === 'PROCESSING') {
        assignments[current.technicianId] = {
          ...task, assigneeId: current.technicianId, assigneeName: current.technicianName,
        };
      }
      assertNotOrderProjectManager(current, ids);
      const newIds = ids.filter((id) => !assignments[id] || assignments[id].status === 'rejected');
      if (!newIds.length) return current;
      const workers = [];
      for (const id of [...newIds].sort((a, b) => a - b)) {
        workers.push(await eligibleWorker(transaction, { ...current, taskData: task as Prisma.JsonObject }, id));
      }
      workers.sort((a, b) => newIds.indexOf(a.id) - newIds.indexOf(b.id));
      const previouslyAssigned = new Set(Object.entries(assignments)
        .filter(([, member]) => member.status !== 'rejected').map(([id]) => Number(id)));
      const replaced = Object.keys(assignments).filter((key) =>
        assignments[key].status === 'rejected' && !newIds.includes(Number(key)),
      );
      const replacementCount = workers.filter((worker) => !assignments[worker.id]).length;
      for (const key of replaced.slice(0, replacementCount)) delete assignments[key];
      for (const worker of workers) {
        assignments[worker.id] = {
          phase: 'construction', status: 'todo', assigneeId: worker.id, assigneeName: worker.name,
          repairDays: task.repairDays ?? 1,
        };
      }
      const stillAssigned = current.technicianId != null &&
        assignments[current.technicianId]?.status !== 'rejected' && assignments[current.technicianId];
      recordCenterAction(details, actor, `派发施工任务给 ${workers.map((worker) => worker.name).join('、')}`);
      const assigned = await transaction.order.update({
        where: { id: current.id },
        data: {
          technicianId: stillAssigned ? current.technicianId : workers[0].id,
          technicianName: stillAssigned ? current.technicianName : workers[0].name,
          status: OrderStatus.PROCESSING,
          taskData: json({ ...task, status: 'doing', constructionAssignments: assignments }),
          mobileData: json(details),
        },
      });
      for (const worker of workers) {
        if (assignments[worker.id] && !previouslyAssigned.has(worker.id)) {
          await this.notifyAssignedWorker(transaction, worker.id, assigned);
        }
      }
      return assigned;
    });
    if (updated.technicianId) await syncTechnicianStats(this.prisma, updated.technicianId);
    return toView(updated, order.requiredSkills);
  }

  private async notifyAssignedWorker(transaction: Prisma.TransactionClient, technicianId: number, order: Order) {
    if (!androidPushConfigured('worker')) return;
    const account = await transaction.mobileAccount.findUnique({ where: { technicianId } });
    if (!account || account.kind !== 'worker' || account.blocked) return;
    await pushOrderNotification(account.id, {
      code: 'auto_dispatched',
      orderNo: order.orderNo,
      params: { taskId: String(order.id) },
      title: 'New assigned job',
      body: order.serviceName,
    }, transaction);
  }

  async uploadDesign(id: number, dataUrl: unknown, user: { city?: string; centerId?: number | null; name?: string }) {
    if (typeof dataUrl !== 'string' || dataUrl.length > 4 * 1024 * 1024 + 32 ||
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      throw new BadRequestException('请上传不超过 3 MB 的 PNG、JPEG 或 WebP 图片。');
    }
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await transaction.order.findFirst({ where: { id, city: user.city } });
      if (!order) throw new NotFoundException('订单不存在');
      const details = document(order.mobileData);
      const task = document(order.taskData);
      if (user.city && (!user.centerId || String(details.centerId) !== String(user.centerId))) {
        throw new NotFoundException('订单不存在');
      }
      const designOpen = order.status === OrderStatus.PENDING || order.status === OrderStatus.PROCESSING;
      if (!designOpen || task.phase !== 'design' ||
          details.state !== 'design_confirm' || details.contractSigned !== true ||
          details.designConfirmed === true) {
        throw new BadRequestException('仅可为已签约且未确认设计的订单上传设计图。');
      }
      const files = strings(details.designFiles);
      if (files.length >= 8) throw new BadRequestException('最多上传 8 张设计图。');
      const file = await storeImageDataUrl(dataUrl, `orders/${order.orderNo}`);
      details.designFiles = [...files, file];
      task.designFiles = details.designFiles;
      if (!order.technicianId) task.status = 'waiting_confirm';
      recordCenterAction(details, user.name ?? '业务中心', '上传设计图');
      const updated = await transaction.order.update({
        where: { id },
        data: { mobileData: json(details), taskData: json(task) },
      });
      if (order.customerId) await pushOrderNotification(order.customerId, {
        code: 'design_submitted',
        title: '设计图待确认',
        body: '设计图已上传，请在订单详情查看并确认。',
        orderNo: order.orderNo,
      }, transaction);
      return toView(updated, await this.requiredSkillsOf(updated));
    });
  }

  /** 订单对应服务项目的技能要求：优先用下单时写入的 serviceId，其次按服务名称匹配 */
  async reviewRefund(id: number, input: {
    decision: 'approved' | 'rejected';
    reviewer: string;
    city?: string;
    centerId?: number | null;
  }) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await transaction.order.findFirst({
        where: { id, city: input.city },
      });
      if (!order) throw new NotFoundException('订单不存在');
      const details = document(order.mobileData);
      if (input.city && (!input.centerId || String(details.centerId) !== String(input.centerId))) {
        throw new NotFoundException('订单不存在');
      }
      const refund = document(details.refundRequest);
      if (order.status !== OrderStatus.CANCELLED || refund.status !== 'pending') {
        throw new BadRequestException('当前订单没有待审核的退款申请');
      }

      if (input.decision === 'rejected' || refund.amount === 0) {
        details.state = 'cancelled';
      }
      details.refundRequest = {
        ...refund,
        status: input.decision,
        reviewedBy: input.reviewer,
        reviewedAt: new Date().toISOString(),
      };
      recordCenterAction(details, input.reviewer, input.decision === 'approved' ? '通过退款审核' : '拒绝退款申请');
      const updated = await transaction.order.update({
        where: { id },
        data: { mobileData: json(details) },
      });
      return toView(updated);
    });
  }

  async reviewUnable(id: number, input: {
    decision: 'approved' | 'rejected';
    actor: string;
    city?: string;
    centerId?: number | null;
  }) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await transaction.order.findFirst({ where: { id, city: input.city } });
      if (!order || (input.city && (!input.centerId ||
          String(document(order.mobileData).centerId) !== String(input.centerId)))) {
        throw new NotFoundException('订单不存在');
      }
      return toView(await reviewUnableOrder(transaction, order, input));
    });
  }

  private async requiredSkillsOf(order: Order): Promise<string[]> {
    const details = (order.mobileData ?? {}) as Record<string, unknown>;
    const serviceId = Number(details.serviceId);
    if (Number.isFinite(serviceId) && serviceId > 0) {
      const item = await this.prisma.serviceItem.findUnique({
        where: { id: serviceId },
        select: { mobileData: true },
      });
      if (item) return serviceSkills(item.mobileData);
    }
    const item = await this.prisma.serviceItem.findFirst({
      where: { name: order.serviceName },
      select: { mobileData: true },
    });
    return item ? serviceSkills(item.mobileData) : [];
  }
}

function assertManagerAccepted(order: Order): void {
  if (order.managerDispatch && (!order.projectManagerId || document(order.mobileData).managerInvitation === 'pending')) {
    throw new BadRequestException('项目经理接单后才能安排人员');
  }
}

function assertNotOrderProjectManager(order: Order, workerIds: number[]): void {
  if (order.managerDispatch && order.projectManagerId !== null && workerIds.includes(order.projectManagerId)) {
    throw new BadRequestException('项目经理不能给自己派发本订单的任务');
  }
}

function isRenovationConstruction(order: Pick<Order, 'mobileData' | 'taskData'>): boolean {
  return document(order.mobileData).type === 'renovation' &&
    document(order.taskData).phase === 'construction';
}

function canDispatchConstruction(order: Order): boolean {
  const details = document(order.mobileData);
  const state = mobileOrderState(order);
  return details.type === 'renovation' &&
    (order.status === OrderStatus.PENDING ||
      (order.status === OrderStatus.PROCESSING && isRenovationConstruction(order))) &&
    (state === 'construction' || state === 'material_confirm') &&
    details.contractSigned === true && details.designConfirmed === true &&
    details.materialConfirmed === true && details.cancellationFeePending !== true &&
    !records(details.payments).some((payment) =>
      (payment.id === 'first' || payment.id === 'material') &&
      Number(payment.amount) > 0 && payment.status !== 'paid');
}

function toView(order: Order, requiredSkills: string[] = []): OrderView {
  const details = document(order.mobileData);
  const { crewSettlements: _settlements, checkinApprovals: _approvals, ...visible } = details;
  const mobileData = {
    ...visible,
    ...(details.state === 'construction' && mobileOrderState(order) === 'material_confirm' ? { state: 'material_confirm' } : {}),
  } as Prisma.JsonObject;
  return {
    ...order,
    mobileData,
    amount: decimalToNumber(order.amount),
    requiredSkills,
    canDispatchConstruction: canDispatchConstruction(order),
  };
}
