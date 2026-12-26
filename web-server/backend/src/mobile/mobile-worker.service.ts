import { loadCourses, requiredTrainingPassed } from './mobile-courses';
import { assertNotBlacklisted, eligibleWorker } from './worker-eligibility';
import { workerIdentity } from '../technicians/worker-roles';
import { dispatchDistanceKm, recentDispatchLocation } from './mobile-dispatch-location';
import { assertWorkerPayoutAccount } from './worker-payout-account.service';
import { workerCity, workerServiceNames } from './worker-service-names';
import { recordRework, reworkOrderId, reworkTask } from './worker-rework';
import { streetPreview } from './street-preview';
import { ticketClaim } from './after-sale-tickets';
import { servicePricing } from './mobile-cancellation';
import { parseMyKad } from './mykad';
import { activeMaterialCatalog, MATERIAL_MODULE, materialsForOrder, priceSelectedMaterials, selectedMaterialLines } from '../common/utils/material-catalog';
import { pushOrderNotification } from './mobile-notification';
import { orderPaymentNodes } from './mobile-payment-plan';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MobileAccount, Order, Prisma } from '@prisma/client';
import { readOrderWorkflow } from '../services/service-workflow';
import { validateOrderSplit } from '../services/order-commission';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { syncTechnicianStats } from '../technicians/technician-stats';
import { applyTechnicianCredit, creditBalance, readCreditSettings, readTechnicianCredit } from '../technicians/technician-credit';
import { loadSettlementLedger, loadWorkboardEarnings, loadWorkerEarnings, lockSettlementOrders } from '../common/utils/worker-earnings';
import { orderServiceSkills, orderServiceSkillsForList } from '../common/utils/order-skills';
import { skillMatched } from '../common/utils/skills';
import { resolveOrderDestination } from './mobile-amap-geocode';
import { clearArrival, coordinates, orderDestination, updateArrival } from './mobile-arrival';
import { storeImagesDeep, withPrivateImages } from './mobile-uploads';
import { mobileOrderState } from './mobile-order-state';
import { loadWorkerAverageRating, loadWorkerReviews } from './order-reviews';
import { reviewDeadline } from './mobile-order-deadlines';
import { archivedSurveyForWorker, constructionAssignments, constructionTeamComplete, orderForWorker, surveyArchiveScope, workerOrderScope } from './construction-team';
import {
  Document,
  chineseDisplayText,
  document,
  json,
  money,
  page,
  records,
  required,
  strings,
  text,
} from './mobile.utils';

function workerTimeline(taskLogs: unknown, orderLogs: unknown, surveyLogs: unknown, technicianName: string | null, design = false) {
  const logs = new Map([...records(surveyLogs), ...records(taskLogs)].map((log) => [log.id, log]));
  const relevantActions = new Set(['decline_repair', 'accept_work', 'reject_work', 'approve_addition',
    'reject_addition', 'unable_approved', 'unable_rejected', 'cancel']);
  for (const log of records(orderLogs)) {
    const label = chineseDisplayText(log.text);
    if (design && label === 'confirm_design' && (log.time ?? log.at)) {
      const id = String(log.id ?? label);
      logs.set(id, { id, at: log.time ?? log.at, text: text(label), type: 'success' });
      continue;
    }
    if (design && !label.startsWith('派发设计') && label !== '上传设计图') continue;
    const assignees = /^派发(?:勘测|设计|施工|维修).*?任务给 (.+)$/.exec(label)?.[1].split('、');
    const isManagement = log.source === 'management' ||
      /^(派发(?:勘测|设计|施工|维修).*任务给 |上传设计图$|取消订单$|开始处理订单$|标记订单已完成$|通过退款审核$|拒绝退款申请$)/.test(label);
    if ((!isManagement && !relevantActions.has(label)) || !log.id || !(log.at ?? log.time)) continue;
    logs.set(log.id, {
      ...log,
      at: log.at ?? log.time,
      ...(isManagement ? { source: 'management' } : {}),
      ...(technicianName && assignees?.includes(technicianName) ? { assigned: true } : {}),
    });
  }
  return [...logs.values()];
}

function rethrowWorkerAcceptError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError &&
      ((error.code === 'P2010' && error.meta?.code === '55P03') ||
        error.code === 'P2028' || error.code === 'P2034')) {
    throw new ConflictException('The job or worker account is busy. Refresh the job and try again.');
  }
  throw error;
}

function grabRole(order: Order) {
  const task = document(order.taskData);
  if (task.phase === 'construction') return null;
  if (task.phase !== 'design') return 'tech';
  const details = document(order.mobileData);
  return details.state === 'design_confirm' && details.contractSigned === true &&
    details.designConfirmed !== true && !strings(details.designFiles).length &&
    (task.status ?? 'todo') === 'todo' ? 'designer' : null;
}

@Injectable()
export class MobileWorkerService {
  constructor(private readonly prisma: PrismaService) {}

  private view(order: Order, requiredSkills: string[] = []): Document {
    const details = document(order.mobileData);
    const task = document(order.taskData);
    const orderState = mobileOrderState(order);
    const isConstruction = constructionWork(details, task, orderState);
    const resumeRepair = needsRectificationReset(order, orderState);
    const surveySubmitted = task.surveyReportSubmitted === true ||
      Boolean(document(document(details.repairQuote).report).solution);
    const surveyComplete = details.type === 'renovation' && !isConstruction && task.phase !== 'design' &&
      task.phase !== 'construction' && surveySubmitted;
    const finishedSurvey = surveyComplete && task.status !== 'unable';
    const awaitingSurveyConfirmation = !isConstruction && orderState === 'repair_quote' &&
      document(task.quote).status === 'waiting_confirm';
    const repairActive = isConstruction && orderState === 'repairing' && task.status === 'waiting_confirm';
    return {

      orderType: details.type ?? 'repair',
      photos: { before: [], during: [], after: [], oldPart: [] },
      auxMaterials: [],
      additions: [],
      repairDays: 1,
      repairLogs: [],
      designFiles: [],
      logs: [],
      ...task,
      ...(finishedSurvey && task.worksheet ? { worksheet: { ...document(task.worksheet), status: 'completed' } } : {}),
      ...(resumeRepair ? {
        phase: 'construction', repairDays: 1, repairLogs: [],
        previousAcceptanceWork: [...records(task.previousAcceptanceWork),
          { ...task, previousAcceptanceWork: undefined }],
      } : {}),
      ...(task.assigneeId ? { additions: records(details.additions) } : {}),
      kind: task.phase === 'design' ? 'design' : isConstruction && details.type === 'renovation' ? 'construction' : 'repair',
      orderState: task.phase === 'design' && details.designConfirmed === true && order.status !== 'CANCELLED'
        ? 'completed' : orderState,
      payments: records(details.payments).filter((line) => line.status === 'paid' &&
        (task.phase !== 'design' || ['first', 'repair', 'service', 'deposit'].includes(String(line.id)))),
      quoteConfirmBy: details.quoteConfirmBy,
      quoteConfirmedAutomatically: details.quoteConfirmedAutomatically === true,
      unableReview: details.unableReview,
      cancellationFeePending: details.cancellationFeePending === true,
      acceptedAt: details.acceptedAt,
      acceptanceIssue: records(details.acceptanceRejections)[0],
      acceptanceRejectedAt: records(details.acceptanceRejections).flatMap((report) =>
        typeof report.submittedAt === 'string' ? [report.submittedAt] : [],
      ),
      surveyReportSubmitted: surveySubmitted,
      completedAt: resumeRepair ? undefined : task.completedAt ?? (surveyComplete ? document(task.quote).submittedAt : undefined),
      constructionWork: isConstruction,
      taskCategory: isConstruction ? 'construction' : 'survey',
      requiredSkills: requiredSkills.map(text),
      ...readOrderWorkflow(details, task),
      id: String(order.id),
      orderId: order.orderNo,
      amount: Number(order.amount),
      title: text(order.serviceName),
      customerName: order.customerName,
      technicianName: order.technicianName,
      address: order.address,
      city: workerCity(order.city),
      phone: order.phone,
      scheduledAt: order.scheduledAt?.toISOString() ?? '',
      status: order.status === 'CANCELLED' ? 'cancelled' :
        finishedSurvey ? 'done' :
        task.phase === 'design' && details.designConfirmed === true ? 'done' :
        orderState === 'after_sale' ? 'done' :
        awaitingSurveyConfirmation ? 'waiting_confirm' :
        !isConstruction && orderState === 'pay_first' && task.status !== 'unable' ? 'waiting_payment' :
        orderState === 'completed' ? 'done' :
        repairActive || resumeRepair ? 'doing' : (task.status ?? 'todo'),
    };
  }

  async list(account: MobileAccount, status?: string, role?: unknown) {
    if (status === 'after_sale') {
      const visits = role === 'designer' || !account.technicianId ? [] : await this.visitHistory(account.technicianId);
      return page(visits);
    }
    if (status === 'cancelled') {
      const cancelled = await this.listTaskViews(account, { status, role });
      return page(cancelled.filter((task) => !task.warrantyRework));
    }
    return page(await this.listTaskViews(account, { status, role }));
  }

  private async visitHistory(technicianId: number) {
    // Pre-team tickets stored only the lead. Look up open visits in this worker's scope.
    const active = await this.prisma.order.findMany({
      where: {
        ...workerOrderScope(technicianId),
        mobileData: { path: ['afterSale', 'status'], equals: 'PROCESSING' },
      },
      select: { mobileData: true },
    });
    const openIds = active.map(order => document(document(order.mobileData).afterSale).ticketId)
      .filter((id): id is string => typeof id === 'string');
    const tickets = await this.prisma.managementRecord.findMany({
      where: { module: 'after-sales', OR: [
        { data: { path: ['technicianId'], equals: technicianId } },
        { data: { path: ['technicianIds'], array_contains: [technicianId] } },
        { id: { in: openIds } },
      ] },
      orderBy: { createdAt: 'desc' },
    });
    const orders = await this.prisma.order.findMany({
      where: { orderNo: { in: tickets.map((row) => String(document(row.data).orderNo)) }, ...workerOrderScope(technicianId) },
    });
    const byNumber = new Map(orders.map((row) => [row.orderNo, row]));
    const names = await workerServiceNames(this.prisma, orders);
    return tickets.flatMap<Document>((row) => {
      const order = byNumber.get(String(document(row.data).orderNo));
      const { technicianIds, reworkVisits } = document(row.data);
      const claim = { ...ticketClaim(row), technicianIds, reworkVisits };
      if (!order || !orderForWorker(order, technicianId) || (claim.status === 'PROCESSING' &&
          document(document(order.mobileData).afterSale).ticketId !== row.id)) return [];
      const visit = reworkTask({ ...order, mobileData: json({ ...document(order.mobileData), afterSale: claim }) as Prisma.JsonObject }, [], technicianId);
      return visit ? [{ ...workerContactView(visit, order.status === 'CANCELLED'), title: names.get(order.id), city: workerCity(order.city) }] : [];
    });
  }

  private async listTaskViews(
    account: MobileAccount,
    options: { status?: string; role?: unknown; activeOnly?: boolean },
  ) {
    const { status, role, activeOnly = false } = options;
    const technicianId = account.technicianId ?? -1;
    const assignedOrders: Prisma.OrderWhereInput = {
      ...workerOrderScope(technicianId),
      ...(activeOnly ? { AND: [{ OR: [{ status: { in: ['PENDING', 'PROCESSING'] } },
        { mobileData: { path: ['afterSale', 'status'], equals: 'PROCESSING' } }] }] } : {}),
    };
    const rows = await this.prisma.order.findMany({
      where: activeOnly ? assignedOrders : {
        OR: [
          assignedOrders,
          surveyArchiveScope(technicianId),
          { mobileData: { path: ['reviewDesigner', 'id'], equals: technicianId } },
          { mobileData: { path: ['rejectedTechnicians', String(technicianId), 'status'], equals: 'rejected' } },
          { mobileData: { path: ['lastWorkerRejection', 'technicianId'], equals: technicianId } },
        ],
      },
      orderBy: { scheduledAt: 'desc' },
    });
    const [requiredSkills, names] = await Promise.all([
      orderServiceSkillsForList(this.prisma, rows),
      workerServiceNames(this.prisma, rows),
    ]);
    return rows.flatMap<Document>((row, index) => {
      const assigned = orderForWorker(row, technicianId);
      const rework = assigned && reworkTask(row, requiredSkills[index], technicianId);
      const survey = activeOnly ? null : archivedSurveyForWorker(row, technicianId);
      const design = activeOnly || role === 'tech' ? null : this.designHistory(row, technicianId, requiredSkills[index]);
      const cancelled = activeOnly ? null : this.rejectedTask(row, technicianId, requiredSkills[index]);
      return [
        ...(rework ? [rework] : []),
        ...(assigned ? [this.view(assigned, requiredSkills[index])] : []),
        ...(survey ? [this.surveyView(survey, requiredSkills[index])] : []),
        ...(design ? [design] : []),
        ...(cancelled ? [cancelled] : []),
      ].map((task) => ({ ...workerContactView(task, row.status === 'CANCELLED'), title: names.get(row.id), city: workerCity(row.city) }));
    })
      .filter((task) => !status || task.status === status)
      .filter((task) => role === 'designer' ? task.kind === 'design' :
        role !== 'tech' || task.kind !== 'design')
      // A new warranty visit can belong to an order from months ago.
      .sort((a, b) => String(b.scheduledAt ?? '').localeCompare(String(a.scheduledAt ?? '')));
  }

  private designHistory(order: Order, technicianId: number, skills: string[]): Document | null {
    const details = document(order.mobileData);
    const designer = document(details.reviewDesigner);
    const task = document(order.taskData);
    if (technicianId <= 0 || designer.id !== technicianId || details.designConfirmed !== true ||
        task.phase === 'design') return null;
    const archive = document(task.designArchive);
    const confirmation = records(details.logs).find((log) => chineseDisplayText(log.text) === 'confirm_design');
    // 设计历史保留用户确认与实付记录，不继承施工日志或验收状态。
    const design = this.view({
      ...order, technicianId, technicianName: String(designer.name ?? ''),
      taskData: json({
        phase: 'design', status: 'done', checkin: archive.checkin,
        logs: workerTimeline(archive.logs, details.logs, [], String(designer.name ?? ''), true),
        completedAt: confirmation?.time ?? archive.completedAt,
        designFiles: details.designFiles ?? archive.designFiles ?? task.designFiles ?? [],
      }) as Prisma.JsonObject,
      mobileData: { type: 'renovation', state: 'completed', designConfirmed: true,
        payments: records(details.payments).filter((line) => line.status === 'paid')
          .map(({ id, name, amount, paidAt }) => ({ id, name, amount, paidAt, status: 'paid' })) as Prisma.JsonArray },
    }, skills);
    return { ...design, id: `design-${order.id}`, status: 'done', orderState: 'completed' };
  }

  async taskDetail(account: MobileAccount, id: string) {
    const historical = /^rejected-\d+$/.test(id);
    const surveyHistory = /^survey-\d+$/.test(id);
    const technicianId = account.technicianId ?? -1;
    const reworkId = reworkOrderId(id);
    const orderId = reworkId ?? Number(id.replace(/^(rejected|survey|design)-/, ''));
    const original = Number.isSafeInteger(orderId) && orderId > 0 && orderId <= 2147483647
      ? await this.prisma.order.findUnique({ where: { id: orderId } }) : null;
    if (id.startsWith('design-')) {
      const history = original && this.designHistory(original, technicianId, []);
      if (!history) throw new NotFoundException('Task not found.');
      return workerContactView(history, original?.status === 'CANCELLED');
    }
    const assigned = original && !historical && !surveyHistory ? orderForWorker(original, technicianId) : null;
    if (reworkId) {
      const task = assigned && original && reworkTask(original, await orderServiceSkills(this.prisma, assigned), technicianId);
      if (!assigned || !task || task.id !== id) {
        if (document(document(assigned?.mobileData).afterSale).ticketId === id.slice(`rework-${orderId}-`.length)) {
          throw new NotFoundException('Task not found.');
        }
        const history = assigned && (await this.visitHistory(technicianId)).find((entry) => entry.id === id);
        if (!history) throw new NotFoundException('Task not found.');
        return history;
      }
      const names = await workerServiceNames(this.prisma, [assigned]);
      return { ...workerContactView(task, assigned.status === 'CANCELLED'), title: names.get(assigned.id), city: workerCity(assigned.city) };
    }
    const survey = original && !historical && !assigned ? archivedSurveyForWorker(original, technicianId) : null;
    const order = historical ? original : assigned ?? survey;
    if (!order || (historical && !this.hasRejection(order, technicianId))) {
      throw new NotFoundException('Task not found.');
    }
    const [skills, pricing, customer, names] = await Promise.all([
      orderServiceSkills(this.prisma, order),
      servicePricing(this.prisma, order, document(order.mobileData).serviceId),
      order.customerId
        ? this.prisma.mobileAccount.findUnique({ where: { id: order.customerId }, select: { profile: true } })
        : null,
      workerServiceNames(this.prisma, [order]),
    ]);
    const customerAvatar = document(customer?.profile).avatar;
    const view = historical ? this.rejectedTask(order, technicianId, skills)! :
      survey ? this.surveyView(survey, skills) : this.view(order, skills);
    const details = document(order.mobileData);
    const archivedSurvey = document(document(original?.taskData).surveyArchive);
    const surveyLogs = assigned && archivedSurvey.assigneeId === technicianId ? archivedSurvey.logs : undefined;
    return workerContactView({
      ...view,
      title: names.get(order.id),
      logs: workerTimeline(view.logs, survey ? [] : details.logs, view.kind === 'design' ? [] : surveyLogs,
        order.technicianName, view.kind === 'design'),
      acceptanceRejections: survey ? [] : records(details.acceptanceRejections).map(({ submittedAt, reason }) => ({ submittedAt, reason })),
      ...pricing,
      customerAvatar: typeof customerAvatar === 'string' ? customerAvatar : undefined,
    }, original?.status === 'CANCELLED');
  }

  private surveyView(order: Order, skills: string[]): Document {
    return {
      ...this.view(order, skills),
      id: `survey-${order.id}`,
      archivedSurvey: true,
      acceptanceIssue: undefined,
      acceptanceRejectedAt: [],
      acceptedAt: undefined,
      kind: 'repair',
      taskCategory: 'survey',
      constructionWork: false,
      status: order.status === 'CANCELLED' ? 'cancelled' : 'done',
    };
  }

  private hasRejection(order: Order, technicianId: number) {
    const details = document(order.mobileData);
    const history = document(document(details.rejectedTechnicians)[technicianId]);
    return history.status === 'rejected' ||
      document(details.lastWorkerRejection).technicianId === technicianId ||
      constructionAssignments(order.taskData)[technicianId]?.status === 'rejected';
  }

  rejectedTask(order: Order, technicianId: number, skills: string[] = []): Document | null {
    if (!this.hasRejection(order, technicianId)) return null;
    const details = document(order.mobileData);
    const history = document(document(details.rejectedTechnicians)[technicianId]);
    const assignment = constructionAssignments(order.taskData)[technicianId];
    const snapshot = document(history.task ?? (assignment?.status === 'rejected' ? assignment : undefined));
    return {
      photos: { before: [], during: [], after: [], oldPart: [] }, additions: [],
      ...snapshot,
      id: `rejected-${order.id}`, orderId: order.orderNo, title: text(order.serviceName),
      orderType: details.type ?? 'repair', kind: history.kind ?? snapshot.kind ?? 'repair',
      status: 'cancelled', orderState: 'cancelled', taskCategory: history.taskCategory ?? 'survey',
      scheduledAt: snapshot.scheduledAt ?? order.scheduledAt?.toISOString() ?? '',
      amount: snapshot.amount ?? Number(order.amount),
      requiredSkills: Array.isArray(snapshot.requiredSkills) ? snapshot.requiredSkills : skills.map(text),
      customerName: snapshot.customerName ?? order.customerName,
      address: snapshot.address ?? order.address,
      phone: snapshot.phone ?? order.phone,
      logs: records(snapshot.logs ?? history.logs),
    };
  }

  async credit(account: MobileAccount) {
    return readTechnicianCredit(this.prisma, account.technicianId ?? -1);
  }

  private async assertCredit(account: MobileAccount, transaction: Prisma.TransactionClient) {
    await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE NOWAIT`;
    const current = await transaction.mobileAccount.findUnique({ where: { id: account.id } });
    const settings = await readCreditSettings(transaction);
    if (creditBalance(current?.profile ?? account.profile, settings) < settings.threshold) {
      throw new ConflictException({
        code: 'credit_below_threshold',
        message: 'Your credit score is below the threshold for accepting jobs.',
      });
    }
  }

  async task(account: MobileAccount, id: string) {
    const order = await this.findWorkerOrder(this.prisma, Number(id) || -1, account.technicianId ?? -1);
    if (!order) throw new NotFoundException('Task not found.');
    return order;
  }

  private async findWorkerOrder(db: Pick<PrismaService, 'order'>, id: number, technicianId: number) {
    const order = await db.order.findUnique({ where: { id } });
    return order ? orderForWorker(order, technicianId) : null;
  }

  async grabDetail(account: MobileAccount, id: string, role?: unknown) {
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0 || orderId > 2147483647) return null;
    const [job] = await this.grab(account, orderId, role);
    return job ?? null;
  }

  async grab(account: MobileAccount, orderId?: number, role?: unknown) {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    await assertNotBlacklisted(this.prisma, technician.id, technician.phone);
    if (technician.status !== 'AVAILABLE') return [];
    const { roles } = workerIdentity(technician.role);
    const [rows, origin] = await Promise.all([
      this.prisma.order.findMany({
        where: { id: orderId, status: 'PENDING', managerDispatch: false, technicianId: null, technicianName: null, city: technician.city },
      }),
      recentDispatchLocation(this.prisma, technician.id),
    ]);
    const available = rows.flatMap((row) => {
      const jobRole = grabRole(row);
      if (!jobRole || !roles.includes(jobRole) || (role !== undefined && role !== jobRole) ||
          this.hasRejection(row, technician.id)) return [];
      return [{ row, jobRole }];
    });
    const orders = available.map(({ row }) => row);
    const [skills, names] = await Promise.all([
      orderServiceSkillsForList(this.prisma, orders),
      workerServiceNames(this.prisma, orders),
    ]);
    const eligible = available
      .map(({ row, jobRole }, index) => ({ row, jobRole, requiredSkills: jobRole === 'designer' ? [] : skills[index] }))
      .filter(({ requiredSkills }) => skillMatched(technician.skills, requiredSkills));
    const customerIds = origin ? [...new Set(eligible.flatMap(({ row }) =>
      row.customerId && !orderDestination(row, null) ? [row.customerId] : [],
    ))] : [];
    const customers = customerIds.length ? await this.prisma.mobileAccount.findMany({
      where: { id: { in: customerIds }, kind: 'customer' },
      select: { id: true, state: true },
    }) : [];
    const stateByCustomer = new Map(customers.map(({ id, state }) => [id, state]));
    return Promise.all(eligible.map(async ({ row, jobRole, requiredSkills }) => {
      const destination = origin
        ? await resolveOrderDestination(row, stateByCustomer.get(row.customerId ?? ''))
        : null;
      const distance = origin && destination ? dispatchDistanceKm(origin, destination) : null;
      const details = document(row.mobileData);
      return {
        id: String(row.id),
        role: jobRole,
        title: names.get(row.id) ?? text(row.serviceName),
        city: workerCity(row.city),
        orderType: details.type ?? 'repair',
        customerName: namePreview(row.customerName),
        address: streetPreview(row.address),
        ...(orderId === undefined ? {} : {
          phone: phonePreview(row.phone),
          urgent: details.urgent === true,
          notes: typeof details.notes === 'string' ? details.notes.trim() : '',
          photos: [...new Set([...strings(details.photos), ...strings(document(details.photoWall).user)])],
        }),
        distanceKm: distance === null ? null : Math.round(distance * 10) / 10,
        amount: Number(row.amount),
        scheduledAt: row.scheduledAt?.toISOString(),
        requiredSkills,
        createdAt: row.createdAt.toISOString(),
      };
    }));
  }

  async acceptGrab(account: MobileAccount, id: string) {
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0 || orderId > 2147483647) {
      throw new BadRequestException('Invalid job ID.');
    }
    const [job] = await this.grab(account, orderId);
    if (!job || job.id !== id)
      throw new ConflictException('Job unavailable or skills do not match.');
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE NOWAIT`;
      const order = await transaction.order.findFirst({
        where: { id: orderId, status: 'PENDING', managerDispatch: false, technicianId: null, technicianName: null },
      });
      if (!order || grabRole(order) !== job.role ||
          this.hasRejection(order, account.technicianId ?? -1)) throw new ConflictException('Job unavailable.');
      const technician = await eligibleWorker(transaction, order, account.technicianId ?? -1, account.id);
      if (job.role !== 'designer') await this.assertCredit(account, transaction);
      const task = this.view(order);
      workerAction({ task, details: document(order.mobileData), body: { action: 'accept' }, actor: technician.name });
      const [acceptLog, ...previousLogs] = records(task.logs);
      const logs = [{ ...acceptLog, claimed: true }, ...previousLogs];
      await transaction.order.update({
        where: { id: orderId },
        data: {
          technicianId: technician.id, technicianName: technician.name, status: 'PROCESSING',
          taskData: json({ ...document(order.taskData), status: task.status, worksheet: task.worksheet, logs }),
        },
      });
      await syncTechnicianStats(transaction, technician.id);
    }, { timeout: 15_000 }).catch(rethrowWorkerAcceptError);
    return { task: await this.taskDetail(account, id), grabCount: 1 };
  }

  async declineGrab(account: MobileAccount, id: string) {
    const technicianId = account.technicianId ?? -1;
    const job = await this.grabDetail(account, id);
    return this.prisma.$transaction(async (transaction) => {
      const orderId = Number(id) || -1;
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await transaction.order.findUnique({ where: { id: orderId } });
      if (order && this.rejectedTask(order, technicianId)) {
        const current = await transaction.mobileAccount.findUnique({ where: { id: account.id } });
        return { creditScore: creditBalance(current?.profile, await readCreditSettings(transaction)) };
      }
      if (!job || !order || order.status !== 'PENDING' || order.technicianId || order.technicianName ||
          grabRole(order) !== job.role) {
        throw new ConflictException('Job is no longer available.');
      }
      const details = document(order.mobileData);
      details.rejectedTechnicians = {
        ...document(details.rejectedTechnicians),
        [technicianId]: { status: 'rejected', kind: job.role === 'designer' ? 'design' : 'repair' },
      };
      await transaction.order.update({ where: { id: order.id }, data: { mobileData: json(details) } });
      const creditScore = await applyTechnicianCredit(transaction, {
        technicianId, event: 'TECH_REJECT_TASK', source: `grab-${order.id}`, orderNo: order.orderNo,
      });
      return { creditScore };
    });
  }

  async arrival(account: MobileAccount, id: string, body: Document) {
    return this.prisma.$transaction(async (db) => {
      const orderId = Number(id) || -1;
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await this.findWorkerOrder(db, orderId, account.technicianId ?? -1);
      if (!order) throw new NotFoundException('Task not found.');
      return updateArrival({ db, order, body });
    });
  }

  async materialCatalog(account: MobileAccount, id: string) {
    const order = await this.task(account, id);
    if (order.status !== 'PROCESSING') throw new ConflictException('Task is not active.');
    return this.prisma.$transaction((db) => materialsForOrder(db, order));
  }

  async additionCatalog(account: MobileAccount, id: string, kind: unknown) {
    const order = await this.task(account, id);
    if (order.status !== 'PROCESSING' ||
        !constructionWork(document(order.mobileData), document(order.taskData), mobileOrderState(order))) {
      throw new ConflictException('Construction task is not active.');
    }
    if (kind === 'material') {
      const materials = await this.prisma.$transaction((db) => activeMaterialCatalog(db));
      return materials.map((material) => ({
        id: material.id,
        name: String(material.name),
        detail: [material.category, material.brand, material.model, material.supplier]
          .filter(Boolean).join(' · '),
        amount: material.unitPrice,
      }));
    }
    if (kind !== 'service') throw new BadRequestException('Invalid addition kind.');
    const services = await this.prisma.serviceItem.findMany({
      where: { enabled: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true, basePrice: true },
    });
    return services.map((item) => ({
      id: String(item.id), name: item.name, detail: item.code, amount: Number(item.basePrice),
    }));
  }

  async action(account: MobileAccount, id: string, body: Document) {
    const accepting = body.action === 'accept';
    const result = await this.prisma.$transaction(async (transaction) => {
      const reworkId = reworkOrderId(id);
      const orderId = reworkId ?? (Number(id) || -1);
      if (accepting) {
        await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE NOWAIT`;
      } else {
        await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      }
      const original = await transaction.order.findUnique({ where: { id: orderId } });
      const technicianId = account.technicianId ?? -1;
      const lastRejection = document(document(original?.mobileData).lastWorkerRejection);
      const order = original && orderForWorker(original, technicianId);
      const assignment = constructionAssignments(original?.taskData)[technicianId];
      const withdrawing = body.action === 'cancel_after_accept';
      if ((body.action === 'reject' || withdrawing) && original && !order && technicianId > 0 &&
          (lastRejection.technicianId === technicianId || assignment?.status === 'rejected' ||
            this.rejectedTask(original, technicianId))) {
        return { id: String(original.id), status: 'rejected' };
      }
      const resumeRepair = order && !reworkId && needsRectificationReset(order, mobileOrderState(order));
      if (!order || (order.status !== 'PROCESSING' && !resumeRepair && !(reworkId && order.status === 'COMPLETED')))
        throw new ConflictException('Task is not active.');
      if (document(order.mobileData).state === 'after_sale' && !reworkId) {
        throw new ConflictException('The original order is already complete.');
      }
      const requiredSkills = await orderServiceSkills(transaction, order);
      let actionBody = body;
      if (body.action === 'checkin') {
        const payload = document(body.payload);
        const photos = strings(payload.photos).filter((uri) => uri.trim());
        if (!photos.length) throw new BadRequestException('A before photo is required.');
        // Older clients may include a fix. Only retain usable coordinates, never wait for GPS or approval.
        const location = document(payload.location);
        const position = coordinates(location);
        const accuracy = location.accuracy;
        const fix = position && typeof accuracy === 'number' && accuracy > 0 && accuracy <= 100
          ? { ...position, accuracy } : undefined;
        delete document(document(order.mobileData).checkinApprovals)[technicianId];
        actionBody = { ...body, payload: { photos, location: fix } };
      }
      if (reworkId) return recordRework(transaction, original!, id, actionBody, requiredSkills, technicianId);
      const task = this.view(order, requiredSkills);
      const details = document(order.mobileData);
      if (resumeRepair) details.state = 'rectification';
      if (body.action === 'checkin' && task.checkin) throw new ConflictException('Already checked in.');
      if (withdrawing && (task.status !== 'doing' || task.checkin || task.kind !== 'repair' ||
          task.constructionWork === true || task.surveyReportSubmitted === true)) {
        throw new ConflictException('Only an accepted survey task before check-in can be cancelled.');
      }
      if (accepting) {
        await eligibleWorker(transaction, order, technicianId, account.id);
        if (task.kind !== 'design') await this.assertCredit(account, transaction);
      }
      if (document(details.unableReview).status === 'pending') {
        throw new ConflictException('The repair cancellation is awaiting review.');
      }
      if (body.action === 'unable' && (task.constructionWork === true ||
          task.status !== 'doing' || !task.checkin ||
          records(details.payments).some((line) => line.status === 'paid' && Number(line.amount) > 0) ||
          !strings(document(body.payload).photos).length)) {
        throw new BadRequestException('Report the problem with photos during the survey.');
      }
      if (body.action === 'design') {
        const assignee = await transaction.technician.findUnique({
          where: { id: order.technicianId ?? -1 },
          select: { role: true },
        });
        if (!workerIdentity(assignee?.role).roles.includes('designer') || task.phase !== 'design') {
          throw new ConflictException('仅负责该设计任务的设计师可以上传图纸。');
        }
      }
      if (task.phase === 'design' && !['accept', 'reject', 'checkin', 'design'].includes(String(body.action))) {
        throw new ConflictException('设计任务仅用于上传设计图。');
      }
      if (body.action === 'addition' && !['repairing', 'construction'].includes(String(task.orderState))) {
        throw new ConflictException('Construction is not active.');
      }
      if (body.action === 'addition' && records(details.acceptanceRejections).length) {
        throw new ConflictException('Rework after a failed acceptance cannot add charges.');
      }
      if (task.orderState === 'rectification' && !['accept', 'reject', 'checkin', 'log', 'complete'].includes(String(body.action))) {
        throw new ConflictException('Only rectification work can be submitted during rectification.');
      }
      const constructionActions = ['log', 'addition', 'complete'];
      if (constructionActions.includes(String(body.action)) && task.constructionWork !== true) {
        throw new ConflictException('请在施工任务中提交施工记录、增项或完工。');
      }
      if (task.constructionWork === true &&
          ['verify', 'detect', 'quote', 'design', 'survey', 'select-materials', 'submit-survey-quote', 'main-material'].includes(String(body.action))) {
        throw new ConflictException('施工任务不再受理勘测操作。');
      }
      if (body.action === 'survey' && (details.type !== 'renovation' || (task.phase && task.phase !== 'survey') ||
          task.orderState !== 'repair_dispatched' || details.contractSigned || task.surveyReportSubmitted)) {
        throw new ConflictException('Not an active renovation survey.');
      }
      if (body.action === 'main-material') {
        throw new ConflictException('Use the material selection workflow.');
      }
      const needsVisitFee = body.action === 'quote' || body.action === 'submit-survey-quote';
      const pricing = needsVisitFee ? await servicePricing(transaction, order, details.serviceId) : null;
      const configuredVisitFee = pricing?.configuredVisitFee ?? 0;
      if (pricing) task.serviceBasePrice = pricing.serviceBasePrice ?? Number(order.amount);
      if (details.cancellationFeePending === true) {
        throw new ConflictException('Cancellation is awaiting payment.');
      }
      if (body.action === 'submit-survey-quote') {
        const draft = document(task.quoteDraft);
        const detection = document(task.detection);
        const materialDraft = document(task.materialDraft);
        const payload = document(body.payload);
        if (task.kind !== 'repair' || task.status !== 'doing' || !task.checkin || !task.verification ||
            document(task.quote).status === 'confirmed') {
          throw new ConflictException('This task cannot submit a repair report.');
        }
        if (!draft.revision || draft.revision !== payload.revision ||
            (materialDraft.id ?? null) !== (payload.materialDraftId ?? null)) {
          throw new ConflictException('The draft changed. Refresh and review it again.');
        }
        validateLaborFee(task, draft.laborFee);
        const diagnosis = required(detection.result, 'diagnosis');
        const solution = required(draft.solution, 'solution');
        const selection = document(task.materialDraft ?? task.materialSelection);
        const items = await priceSelectedMaterials(transaction, selection);
        const now = new Date().toISOString();
        if (selection.status !== 'confirmed' && items.length) {
          const submitted = {
            id: randomUUID(), status: 'pending', submittedAt: now, items, bundledWithQuote: true,
          };
          task.materialSelection = submitted;
          details.materialSelection = submitted;
        } else if (selection.status !== 'confirmed') {
          delete task.materialSelection;
          delete details.materialSelection;
        }
        task.repairDays = draft.repairDays ?? 1;
        saveRepairQuote(task, details, {
          ...draft, ...laborRange(task), visitFee: configuredVisitFee, revision: randomUUID(),
        }, items);
        const quote = document(details.repairQuote);
        quote.report = { diagnosis, solution };
        const gross = money(Number(draft.laborFee) + Number(draft.urgentFee) + Number(quote.auxFee));
        quote.total = money(gross - Math.min(gross, money(Number(details.discount ?? 0))));
        details.state = 'repair_quote';
        task.surveyReportSubmitted = true;
        task.status = details.type === 'renovation' ? 'done' : 'waiting_confirm';
        task.completedAt = now;
        delete task.quoteDraft;
        delete task.materialDraft;
        task.logs = [
          { id: randomUUID(), at: now, text: text('submit-survey-quote'), actor: order.technicianName, type: 'info' },
          ...records(task.logs),
        ];
        const updated = await transaction.order.update({
          where: { id: order.id },
          data: { taskData: json(task), mobileData: json(details) },
        });
        if (order.customerId) {
          await pushOrderNotification(order.customerId, {
            code: 'repair_quote_submitted',
            title: '勘测报告和报价待确认',
            body: '技师已提交勘测报告、材料清单和维修报价，请在订单详情确认。',
            orderNo: order.orderNo,
          }, transaction);
        }
        return this.view(updated, requiredSkills);
      }
      if (body.action === 'select-materials') {
        if (document(task.quote).status === 'confirmed') {
          throw new ConflictException('The customer has already confirmed the quote.');
        }
        if (task.status !== 'doing' || !task.checkin || !task.verification) {
          throw new ConflictException('完成上门打卡及三重核验后才能提交材料清单');
        }
        if (document(details.materialSelection).status === 'confirmed') {
          throw new ConflictException('客户已确认该材料清单');
        }
        const payload = document(body.payload);
        const draftOnly = task.kind === 'repair';
        const items = draftOnly && Array.isArray(payload.items) && payload.items.length === 0
          ? []
          : await selectedMaterialLines(transaction, order, payload.items);
        if (draftOnly) {
          task.materialDraft = { id: randomUUID(), items };
          const updated = await transaction.order.update({
            where: { id: order.id },
            data: { taskData: json(task) },
          });
          return this.view(updated, requiredSkills);
        }
        const at = new Date().toISOString();
        const selection = { id: randomUUID(), status: 'pending', submittedAt: at, items };
        task.materialSelection = selection;
        details.materialSelection = selection;
        if (task.quote) saveRepairQuote(task, details, document(task.quote), items);
        task.logs = [{ id: randomUUID(), at, text: text('已提交材料清单'), type: 'info' },
          ...records(task.logs)];
        const updated = await transaction.order.update({
          where: { id: order.id },
          data: { taskData: json(task), mobileData: json(details) },
        });
        if (order.customerId) {
          await pushOrderNotification(order.customerId, {
            code: 'materials_submitted',
            title: '材料清单待确认',
            body: '技师已提交材料清单，请在订单详情查看并确认。',
            orderNo: order.orderNo,
          }, transaction);
        }
        return this.view(updated, requiredSkills);
      }
      const additionPayload = document(actionBody.payload);
      if (body.action === 'addition') {
        const quantity = additionPayload.quantity === undefined ? 1 : additionPayload.quantity;
        if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
          throw new BadRequestException('Invalid addition quantity.');
        }
        let price: unknown;
        const catalogId = required(additionPayload.catalogId, 'catalogId');
        let name: unknown;
        if (additionPayload.kind === 'service' && /^\d+$/.test(catalogId) &&
            Number(catalogId) <= 2147483647) {
          const item = await transaction.serviceItem.findFirst({
            where: { id: Number(catalogId), enabled: true },
            select: { name: true, basePrice: true },
          });
          name = item?.name;
          price = Number(item?.basePrice);
        } else if (additionPayload.kind === 'material') {
          const record = await transaction.managementRecord.findUnique({
            where: { id: catalogId },
            select: { module: true, data: true },
          });
          const material = document(record?.data);
          if (record?.module === MATERIAL_MODULE && material.status === 'enabled') {
            name = material.name;
            price = material.salePrice;
          }
        }
        if (typeof name !== 'string' || !name.trim()) {
          throw new BadRequestException('The selected catalog item is unavailable.');
        }
        const unitPrice = money(price);
        actionBody = { ...actionBody, payload: {
          ...additionPayload, name, catalogId, quantity, unitPrice, amount: money(unitPrice * quantity),
        } };
      }
      const today = body.action === 'log'
        ? records(task.repairLogs).find(entry => entry.date === repairDate()) : undefined;
      const storedBody = await storeImagesDeep(actionBody, `orders/${order.orderNo}`,
        [...strings(today?.beforePhotos), ...strings(today?.afterPhotos)]);
      const pricedMaterials = body.action === 'quote'
        ? await priceSelectedMaterials(transaction, details.materialSelection)
        : [];
      const aggregate = document(original?.taskData);
      const assignments = constructionAssignments(aggregate);
      const teamTask = assignments[technicianId];
      const canHandover = !teamTask || constructionTeamComplete({
        ...assignments, [technicianId]: { ...teamTask, status: 'waiting_confirm' },
      });
      const previousWall = document(details.photoWall);
      workerAction({ task, details, body: storedBody, pricedMaterials, canHandover, configuredVisitFee,
        actor: order.technicianName });
      if (body.action === 'design') {
        details.reviewDesigner = { id: technicianId, name: order.technicianName };
      }
      const rejected = task.status === 'rejected';
      if (rejected) {
        details.logs = [records(task.logs)[0], ...records(details.logs)];
        details.lastWorkerRejection = { technicianId };
        details.rejectedTechnicians = {
          ...document(details.rejectedTechnicians),
          [technicianId]: {
            status: 'rejected', kind: task.kind, taskCategory: task.taskCategory,
            task,
          },
        };
      }
      let replacement: Document | undefined;
      let allRejected = false;
      if (teamTask) {
        assignments[technicianId] = task;
        allRejected = rejected && Object.values(assignments).every((member) => member.status === 'rejected');
        if (rejected && original?.technicianId === technicianId) {
          replacement = Object.values(assignments).find(member => member.status !== 'rejected');
        }
        if (rejected && constructionTeamComplete(assignments)) beginHandover(details);
        aggregate.constructionAssignments = assignments;
        aggregate.status = allRejected ? 'todo' : details.state === 'acceptance' ? 'waiting_confirm' : 'doing';
        if (task.checkin && !aggregate.checkin) aggregate.checkin = task.checkin;
        if (task.worksheet && (!aggregate.worksheet || details.state === 'acceptance')) {
          aggregate.worksheet = task.worksheet;
        }
        aggregate.logs = [records(task.logs)[0], ...records(aggregate.logs)];
        aggregate.repairLogs = Object.values(assignments).flatMap((entry) =>
          records(entry.repairLogs).map((log) => ({ ...log, technicianName: entry.assigneeName })),
        );
        const wall = document(details.photoWall);
        details.photoWall = Object.fromEntries(['before', 'during', 'after', 'oldPart'].map((stage) =>
          [stage, [...new Set([...strings(previousWall[stage]), ...strings(wall[stage]), ...strings(document(task.photos)[stage])])]],
        ));
        if (details.state === 'acceptance') {
          const latest = Object.values(assignments)
            .filter(member => member.status === 'waiting_confirm')
            .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)))[0];
          aggregate.completedAt = latest.completedAt;
          if (latest.worksheet) aggregate.worksheet = latest.worksheet;
        }
      }
      const updated = await transaction.order.update({
        where: { id: order.id },
        data: {
          taskData: teamTask ? json(aggregate) : rejected
            ? json(['construction', 'design'].includes(String(task.phase))
              ? { ...document(order.taskData), status: 'todo' } : {})
            : json(task),
          mobileData: json(details),
          ...(replacement?.assigneeId ? {
            technicianId: Number(replacement.assigneeId), technicianName: String(replacement.assigneeName ?? ''),
          } : {}),
          ...(resumeRepair ? { status: 'PROCESSING' as const } : {}),
          ...(rejected && (!teamTask || allRejected)
            ? { technicianId: null, technicianName: null, status: 'PENDING' as const }
            : {}),
        },
      });
      if (body.action === 'design' && order.customerId) {
        await pushOrderNotification(order.customerId, {
          code: 'design_submitted',
          title: '设计图待确认',
          body: '设计图已上传，请在订单详情查看并确认。',
          orderNo: order.orderNo,
        }, transaction);
      }
      if (body.action === 'addition' && order.customerId) {
        await pushOrderNotification(order.customerId, {
          code: 'addition_submitted',
          title: '维修增项待确认',
          body: '技师提交了维修增项，请在订单详情查看并确认。',
          orderNo: order.orderNo,
        }, transaction);
      }
      if ((body.action === 'complete' || (teamTask && rejected)) && ['acceptance', 'repair_acceptance'].includes(String(details.state)) && order.customerId) {
        await pushOrderNotification(order.customerId, {
          code: 'construction_completed',
          params: { stage: task.orderState === 'rectification' ? 'rectification' : 'construction' },
          title: task.orderState === 'rectification' ? '整改已完成，待重新验收' : '施工已完成，待验收',
          body: task.orderState === 'rectification' ? '整改已完成，请在订单详情重新验收。' : '施工任务均已完成，请在订单详情验收。',
          orderNo: order.orderNo,
        }, transaction);
      }
      if (rejected || task.checkin) await clearArrival(transaction, order);
      if (rejected && technicianId > 0) {
        await applyTechnicianCredit(transaction, {
          technicianId, event: withdrawing ? 'TECH_CANCEL_AFTER_ACCEPT' : 'TECH_REJECT_TASK',
          source: String(records(task.logs)[0].id),
          orderNo: order.orderNo,
        });
        await syncTechnicianStats(transaction, technicianId);
      }
      return workerContactView(rejected ? task : this.view(orderForWorker(updated, technicianId) ?? updated, requiredSkills));
    }, accepting ? { timeout: 15_000 } : undefined).catch((error: unknown) => {
      if (accepting) return rethrowWorkerAcceptError(error);
      throw error;
    });
    return result;
  }

  async workboard(account: MobileAccount, role?: unknown) {
    // Each loader can issue multiple concurrent queries. Stage them so a single
    // workboard refresh doesn't queue more queries than the production pool.
    const tasks = await this.listTaskViews(account, { role, activeOnly: true });
    const courses = await loadCourses(this.prisma, account);
    const worker = await this.profile(account);
    const earnings = await loadWorkboardEarnings(this.prisma, account);
    const grabJobs = await this.grab(account, undefined, role);
    const requiredCourses = courses.filter((course) => course.type === 'required');
    // 收入按服务分账规则实时计算，覆盖账号初始化时的静态统计
    const stats = {
      ...document(worker.stats),
      monthEarnings: earnings.monthEarnings,
      todayEarnings: earnings.todayEarnings,
    };
    return {
      worker: { ...worker, stats },
      stats,
      requiredCourses: requiredCourses.map(({ exam: _exam, ...course }) => course),
      // 没有必修课时视为培训要求已满足，避免技师被错误锁单
      trainingComplete: requiredTrainingPassed(requiredCourses),
      grabJobs,
      todoTasks: tasks.filter((task) => ['todo', 'doing'].includes(String(task.status))),
      unreadNotifications: 0,
    };
  }

  /** 服务者档案：附带后台人员类型，师傅端据此默认展示技师 / 设计师工作台 */
  async profile(account: MobileAccount): Promise<Document> {
    const [technician, settings, avgRating] = await Promise.all([
      account.technicianId ? this.prisma.technician.findUnique({ where: { id: account.technicianId } }) : null,
      readCreditSettings(this.prisma),
      loadWorkerAverageRating(this.prisma, account.technicianId),
    ]);
    const profile = document(account.profile);
    return {
      ...profile,
      id: account.id,
      phone: account.phone,
      name: technician?.name ?? profile.name,
      nickname: technician?.name ?? profile.nickname,
      ...(Array.isArray(technician?.skills) ? { skills: technician.skills.map(text) } : {}),
      ...workerIdentity(technician?.role),
      creditScore: creditBalance(account.profile, settings),
      stats: { ...document(profile.stats), avgRating },
    };
  }

  async earnings(account: MobileAccount) {
    const { withdrawalBase, ...summary } = await loadWorkerEarnings(this.prisma, account);
    return { ...summary, withdrawable: withdrawalBase };
  }

  async withdraw(account: MobileAccount, body: Document) {
    const amount = money(body.amount);
    const amountCents = Math.round(amount * 100);
    if (!Number.isSafeInteger(amountCents) || amount <= 0 || amount !== body.amount) {
      throw new BadRequestException('Enter a positive withdrawal amount with at most two decimal places.');
    }
    return this.prisma.$transaction(async db => {
      const [locked] = await db.$queryRaw<{ technicianId: number | null; blocked: boolean }[]>
        `SELECT "technicianId", blocked FROM mobile_accounts WHERE id = ${account.id} AND kind = 'worker' FOR UPDATE`;
      if (!locked?.technicianId || locked.blocked || locked.technicianId !== account.technicianId) {
        throw new ConflictException('Worker account is unavailable.');
      }
      const { bank, last4 } = await assertWorkerPayoutAccount(db, account.id);
      const ids = await lockSettlementOrders(db, locked.technicianId);
      const { entries } = await loadSettlementLedger(db, locked.technicianId, ids);
      let remaining = amountCents;
      let balance = 0;
      const allocations: Array<{ orderNo: string; amount: number }> = [];
      for (const entry of entries) {
        balance += entry.available;
        const applied = Math.min(remaining, entry.available);
        if (applied <= 0) continue;
        validateOrderSplit(entry.split);
        const details = document(entry.order.mobileData);
        if (!details.serviceSplit) {
          await db.order.update({
            where: { id: entry.order.id },
            data: { mobileData: json({ ...details, serviceSplit: entry.split }), updatedAt: entry.order.updatedAt },
          });
        }
        allocations.push({ orderNo: entry.order.orderNo, amount: applied / 100 });
        remaining -= applied;
      }
      if (remaining > 0) throw new BadRequestException('Withdrawal exceeds the available balance.');
      const record = await db.managementRecord.create({
        data: {
          module: 'withdrawals',
          data: json({
            technicianId: locked.technicianId,
            technicianName: entries[0].technician.name,
            amount,
            allocations,
            method: 'BANK_TRANSFER',
            account: `${bank} ****${last4}`,
            status: 'PENDING',
            requestedAt: new Date().toISOString(),
          }),
        },
      });
      return { id: record.id, amount, status: 'PENDING', withdrawable: (balance - amountCents) / 100 };
    });
  }

  /** 师傅实名认证：读取后台审核结果 */
  async realName(account: MobileAccount): Promise<Document> {
    const record = await this.findCredential(account, 'real-name');
    if (!record) {
      return { status: 'unverified', name: '', idNumber: '', idType: 'mykad' };
    }
    return {
      status:
        record.data.status === 'APPROVED'
          ? 'verified'
          : record.data.status === 'REJECTED'
            ? 'unverified'
            : 'pending',
      name: String(record.data.name ?? ''),
      idNumber: String(record.data.idNumber ?? ''),
      idType: String(record.data.idType ?? 'mykad'),
      verifiedAt: record.data.verifiedAt ? String(record.data.verifiedAt) : undefined,
      rejectReason: record.data.rejectReason ? String(record.data.rejectReason) : undefined,
    };
  }

  /** 师傅实名认证提交：写 management_records，后台「人员管理 → 实名认证审核」处理 */
  async submitRealName(account: MobileAccount, body: Document): Promise<Document> {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const name = required(body.name, 'name');
    let idNumber = required(body.idNumber, 'idNumber');
    const idType = String(body.idType ?? 'mykad');
    if (!['mykad', 'passport'].includes(idType)) {
      throw new BadRequestException('Choose MyKad or passport.');
    }
    if (idType === 'mykad') {
      const parsed = parseMyKad(idNumber);
      if (!parsed) {
        throw new BadRequestException('Enter a valid 12-digit MyKad number.');
      }
      const { gender } = document(account.profile);
      if ((gender === 'female' || gender === 'male') && parsed.gender !== gender) {
        throw new BadRequestException('The MyKad number does not match the profile gender.');
      }
      idNumber = parsed.number;
    }
    const normalized = idNumber.toUpperCase().replace(/[\s-]/g, '');
    if (!normalized || normalized.length > 64) throw new BadRequestException('Invalid identity number.');
    const idNumberHash = createHash('sha256').update(normalized).digest('hex');
    await withPrivateImages(strings(body.photos), (photos) => this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      const current = await db.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
      const gender = document(current.profile).gender;
      if (idType === 'mykad' && gender && parseMyKad(idNumber)?.gender !== gender) {
        throw new BadRequestException('The MyKad number does not match the profile gender.');
      }
      const existing = await this.findCredential(current, 'real-name', db);
      if (existing && existing.data.status !== 'REJECTED') {
        throw new ConflictException('Identity verification already submitted.');
      }
      // Lock the normalized number across accounts, including rows written before hashes were added.
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${idNumberHash}, 0))`;
      const duplicate = await db.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM management_records
        WHERE module = 'worker-credentials' AND data->>'kind' = 'real-name'
          AND data->>'status' IN ('APPROVED', 'PENDING')
          AND (data->>'idNumberHash' = ${idNumberHash} OR (NOT (data ? 'idNumberHash') AND
            regexp_replace(upper(data->>'idNumber'), '[[:space:]-]', '', 'g') = ${normalized}))
        LIMIT 1`;
      if (duplicate.length) throw new ConflictException('Identity number already registered.');
      const data = json({
        technicianId: technician.id, technicianName: technician.name, kind: 'real-name',
        name, idNumber, idNumberHash, idType, photos, status: 'PENDING', submittedAt: new Date().toISOString(),
      });
      if (existing) await db.managementRecord.update({ where: { id: existing.id }, data: { data } });
      else await db.managementRecord.create({ data: { module: 'worker-credentials', data } });
    }));
    return this.realName(account);
  }

  /** CIDB / 其他技能证书列表 */
  async certs(account: MobileAccount) {
    if (account.technicianId == null) return page([]);
    const rows = await this.prisma.$queryRaw<Array<{
      id: string;
      kind: string | null;
      name: string | null;
      number: string | null;
      validUntil: string | null;
      status: string | null;
      photoCount: number;
    }>>`
      SELECT id, data->>'kind' AS kind, data->>'name' AS name, data->>'number' AS number,
             data->>'validUntil' AS "validUntil", data->>'status' AS status,
             CASE WHEN jsonb_typeof(data->'photos') = 'array'
               THEN jsonb_array_length(data->'photos') ELSE 0 END AS "photoCount"
      FROM management_records
      WHERE module = 'worker-certs' AND data->>'technicianId' = ${String(account.technicianId)}
      ORDER BY "createdAt" DESC, id DESC
    `;
    return page(
      rows.map((row) => ({
        id: row.id,
        kind: row.kind === 'other' ? 'other' : 'cidb',
        name: text(String(row.name ?? '')),
        number: String(row.number ?? ''),
        validUntil: String(row.validUntil ?? ''),
        status: this.certStatus(row),
        photoCount: row.photoCount,
      })),
    );
  }

  /** 上传技能证书，后台「培训认证 → 证书审核」处理 */
  async uploadCert(account: MobileAccount, body: Document): Promise<Document> {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const number = required(body.number, 'number');
    const photos = strings(body.photos);
    if (!photos.length) throw new BadRequestException('Upload the certificate photo.');
    const record = await withPrivateImages(photos, (refs) => this.prisma.managementRecord.create({
      data: {
        module: 'worker-certs',
        data: json({
          technicianId: technician.id,
          technicianName: technician.name,
          kind: body.kind === 'other' ? 'other' : 'cidb',
          name: required(body.name, 'name'),
          number,
          validUntil: String(body.validUntil ?? ''),
          photos: refs,
          status: 'PENDING',
          submittedAt: new Date().toISOString(),
        }),
      },
    }));
    return {
      id: record.id,
      kind: body.kind === 'other' ? 'other' : 'cidb',
      name: text(String(body.name)),
      number,
      validUntil: String(body.validUntil ?? ''),
      status: 'pending',
      photoCount: photos.length,
    };
  }

  /** 个人保险 */
  async insurance(account: MobileAccount): Promise<Document> {
    const record = await this.findCredential(account, 'insurance');
    if (!record) {
      return { status: 'none', provider: '', policyNo: '', coverage: text(''), validUntil: '' };
    }
    return {
      status:
        record.data.status === 'APPROVED'
          ? 'uploaded'
          : record.data.status === 'REJECTED'
            ? 'none'
            : 'pending',
      provider: String(record.data.provider ?? ''),
      policyNo: String(record.data.policyNo ?? ''),
      coverage: text(String(record.data.coverage ?? '')),
      validUntil: String(record.data.validUntil ?? ''),
      photoCount: strings(record.data.photos).length,
    };
  }

  async submitInsurance(account: MobileAccount, body: Document): Promise<Document> {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const provider = required(body.provider, 'provider');
    const policyNo = required(body.policyNo, 'policyNo');
    const photos = strings(body.photos);
    if (!photos.length) throw new BadRequestException('Upload the policy photo.');
    await withPrivateImages(photos, (refs) => this.saveCredential(account, 'insurance', {
      technicianId: technician.id,
      technicianName: technician.name,
      provider,
      policyNo,
      coverage: String(body.coverage ?? ''),
      validUntil: String(body.validUntil ?? ''),
      photos: refs,
      status: 'PENDING',
      submittedAt: new Date().toISOString(),
    }));
    return this.insurance(account);
  }

  private async findCredential(account: MobileAccount, kind: string, db: Pick<Prisma.TransactionClient, 'managementRecord'> = this.prisma) {
    const technicianId = account.technicianId;
    if (technicianId == null) return undefined;
    const rows = await db.managementRecord.findMany({
      where: {
        module: 'worker-credentials',
        data: { path: ['kind'], equals: kind },
        OR: [
          { data: { path: ['technicianId'], equals: technicianId } },
          { data: { path: ['technicianId'], equals: String(technicianId) } },
        ],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, data: true },
      take: 1,
    });
    const row = rows[0];
    return row ? { id: row.id, data: document(row.data) } : undefined;
  }

  private async saveCredential(account: MobileAccount, kind: string, payload: Document) {
    const existing = await this.findCredential(account, kind);
    if (existing) {
      await this.prisma.managementRecord.update({
        where: { id: existing.id },
        data: { data: json({ ...existing.data, ...payload, kind }) },
      });
      return;
    }
    await this.prisma.managementRecord.create({
      data: { module: 'worker-credentials', data: json({ ...payload, kind }) },
    });
  }

  private certStatus(row: Document) {
    if (row.status === 'APPROVED') {
      const until = row.validUntil ? new Date(String(row.validUntil)).getTime() : 0;
      if (until && until - Date.now() < 60 * 24 * 3600 * 1000) return 'expiring';
      return 'approved';
    }
    if (row.status === 'REJECTED') return 'rejected';
    return 'pending';
  }

  async ratings(account: MobileAccount) {
    const reviews = await loadWorkerReviews(this.prisma, account.technicianId);
    return page(reviews.map(({ order, review }) => ({
      id: String(order.id),
      taskId: String(order.id),
      orderNo: order.orderNo,
      stars: review.rating,
      tags: review.tags.map(text),
      comment: text(review.comment),
      customer: review.anonymous ? '' : order.customerName,
      date: review.reviewedAt || order.updatedAt.toISOString(),
    })));
  }
}

function validateLaborFee(task: Document, amount: unknown) {
  if (!document(task.detection).result) throw new ConflictException('Complete the inspection before quoting.');
  const fee = money(amount);
  if (!Number.isFinite(fee) || fee <= 0) {
    throw new BadRequestException('Labour fee must be positive.');
  }
  return fee;
}

function laborRange(task: Document) {
  const price = Number(task.serviceBasePrice ?? task.amount) || 0;
  const step = 10 ** (String(Math.trunc(price)).length - 1);
  return { laborMin: money(Math.max(0, price - step)), laborMax: money(price + step) };
}

function namePreview(value: unknown) {
  const name = Array.from(String(value ?? '').trim());
  if (!name.length) return '';
  return name.length === 1 ? '***' : name[0] + '***';
}

function phonePreview(value: unknown) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length < 10 ? '****' : digits.slice(0, 3) + '****' + digits.slice(-4);
}

// Redact only responses so accepting a task preserves the original contact details.
function workerContactView(task: Document, cancelled = false): Document {
  if (!cancelled && !['todo', 'rejected', 'cancelled', 'unable'].includes(String(task.status))) return task;
  // Stored task snapshots and team members may include the same contact fields.
  function redact(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(redact);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => {
      if (key === 'customerName' || key === 'signedBy' || key === 'actor' && entry === task.customerName) {
        return [key, namePreview(entry)];
      }
      if (key === 'phone') return [key, phonePreview(entry)];
      if (key === 'address') return [key, streetPreview(String(entry ?? ''))];
      if (key === 'customerAvatar') return [key, undefined];
      return [key, redact(entry)];
    }));
  }
  return document(redact(task));
}

function saveRepairQuote(task: Document, details: Document, fees: Document, items: Document[]) {
  details.quoteConfirmBy = reviewDeadline();
  const auxFee = items.reduce((cents, item) =>
    cents + Math.round(money(item.unitPrice) * 100) * Number(item.quantity), 0) / 100;
  const quote = {
    ...fees,
    auxFee,
    status: 'waiting_confirm',
    submittedAt: new Date().toISOString(),
    ...(task.quote ? { revision: randomUUID() } : {}),
  };
  task.quote = quote;
  details.repairQuote = {
    ...quote,
    total: money(Number(fees.visitFee) + Number(fees.laborFee) + auxFee + Number(fees.urgentFee)),
  };
}

function workerAction(input: {
  task: Document;
  details: Document;
  body: Document;
  pricedMaterials?: Document[];
  configuredVisitFee?: number;
  canHandover?: boolean;
  actor?: string | null;
}) {
  const { task, details, body } = input;
  const payload = document(body.payload);
  const photos = document(task.photos);
  const action = required(body.action, 'action');
  if (action === 'accept' || action === 'reject' || action === 'cancel_after_accept') {
    if (task.status !== (action === 'cancel_after_accept' ? 'doing' : 'todo')) {
      throw new ConflictException('Task is not in the expected state.');
    }
    task.status = action === 'accept' ? 'doing' : 'rejected';
    if (action === 'accept') {
      task.worksheet = {
        no: `WO-${String(task.orderId ?? '').replace(/[^0-9]/g, '').slice(-10) || randomUUID().slice(0, 8)}`,
        orderNo: task.orderId,
        generatedAt: new Date().toISOString(),
        signedBy: '',
        status: 'open',
      };
    }
  } else {
    if (task.status !== 'doing') throw new ConflictException('Task is not in progress.');
    performWork({
      task, details, payload: { ...payload, action },
      configuredVisitFee: input.configuredVisitFee ?? 0,
      pricedMaterials: input.pricedMaterials ?? [], canHandover: input.canHandover ?? true,
    });
  }
  task.photos = photos;
  const logs = records(task.logs);
  logs.unshift({
    id: randomUUID(),
    at: new Date().toISOString(),
    actor: input.actor ?? task.technicianName,
    text: text(action),
    type: 'info',
    ...(action === 'addition' ? { additionId: records(task.additions).at(-1)?.id } : {}),
    ...(action === 'complete' ? { awaitingAcceptance: input.canHandover ?? true } : {}),
  });
  task.logs = logs;
  const wall = document(details.photoWall);
  details.photoWall = {
    ...wall,
    before: photos.before ?? [],
    during: photos.during ?? [],
    after: photos.after ?? [],
  };
}

// 部分旧维修单仅记录了验收驳回，技师任务仍停留在上一次完工。
function needsRectificationReset(order: Order, state: unknown): boolean {
  if (state !== 'rectification' || !['PROCESSING', 'COMPLETED'].includes(order.status)) return false;
  const details = document(order.mobileData);
  const task = document(order.taskData);
  if (details.type === 'renovation' || task.assigneeId || details.acceptedAt ||
      !['done', 'waiting_confirm'].includes(String(task.status)) ||
      document(task.quote).status !== 'confirmed') return false;
  const rejection = records(details.acceptanceRejections)[0];
  const rejectedAt = Date.parse(String(rejection?.submittedAt));
  if (!Number.isFinite(rejectedAt) || Date.parse(String(task.completedAt)) > rejectedAt) return false;
  const final = records(details.payments).find((line) => line.id === 'final');
  if (final?.status === 'paid') return false;
  return order.status === 'PROCESSING' || (Number(final?.amount) > 0 &&
    ['scheduled', 'pending'].includes(String(final?.status)));
}

function constructionWork(details: Document, task: Document, state: unknown): boolean {
  if (details.type === 'renovation') {
    return task.phase === 'construction' && details.contractSigned === true &&
      details.designConfirmed === true && ['construction', 'acceptance', 'rectification', 'completed'].includes(String(state));
  }
  return (task.phase === 'construction' || document(task.quote).status === 'confirmed') &&
    ['repairing', 'repair_acceptance', 'rectification', 'completed'].includes(String(state));
}

function repairDate() {
  // Both service regions use UTC+08:00.
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function performWork(input: {
  task: Document;
  details: Document;
  payload: Document;
  pricedMaterials: Document[];
  configuredVisitFee: number;
  canHandover: boolean;
}) {
  const { task, details, payload } = input;
  const photos = document(task.photos);
  const incoming = strings(payload.photos);
  const action = payload.action;
  if (action === 'checkin') {
    if (!incoming.length) throw new BadRequestException('A before photo is required.');
    task.checkin = {
      at: new Date().toISOString(),
      photoCount: incoming.length,
      location: payload.location,
    };
    photos.before = [...strings(photos.before), ...incoming];
    return;
  }
  if (!task.checkin && !(action === 'design' && task.phase === 'design')) {
    throw new ConflictException('Check in before starting work.');
  }
  if (action === 'verify') {
    const checks = document(payload.checks);
    for (const key of ['identity', 'order', 'address']) {
      if (checks[key] !== true) throw new BadRequestException('Complete all three verifications.');
    }
    if (payload.recordingConsent !== true)
      throw new BadRequestException('Customer consent for recording is required.');
    const verification = {
      checks: { identity: true, order: true, address: true },
      product: { photos: strings(payload.photos) },
      recording: {
        consent: true,
        startedAt: new Date().toISOString(),
      },
      verifiedAt: new Date().toISOString(),
    };
    task.verification = verification;
    return;
  }
  if (action === 'detect') {
    const items = strings(payload.items);
    const configured = readOrderWorkflow(details, task).inspectionItems;
    if ((!configured || configured.length) && !items.length) {
      throw new BadRequestException('Select the standard test items.');
    }
    if (configured && items.some((item) => !configured.includes(item))) {
      throw new BadRequestException('Select the standard test items.');
    }
    task.detection = {
      items,
      result: String(required(payload.result, 'result')),
      note: String(payload.note ?? ''),
      photos: incoming,
      detectedAt: new Date().toISOString(),
    };
    return;
  }
  if (action === 'quote') {
    if (!task.verification) throw new ConflictException('Complete the three-step verification first.');
    if (task.quote && (document(task.quote).status !== 'waiting_confirm' || details.state !== 'repair_quote')) {
      throw new ConflictException('This quote can no longer be edited.');
    }
    const laborFee = validateLaborFee(task, payload.laborFee);
    if (records(payload.materials).length)
      throw new BadRequestException('Material catalog is not configured.');
    const fees = {
      visitFee: input.configuredVisitFee,
      laborFee,
      urgentFee: readOrderWorkflow(details, task).urgentCalloutFee,
      ...laborRange(task),
      materials: [],
    };
    if (task.kind === 'repair') {
      const repairDays = payload.repairDays ?? 1;
      if (typeof repairDays !== 'number' || !Number.isSafeInteger(repairDays) || repairDays < 1) {
        throw new BadRequestException('Enter a valid number of repair days.');
      }
      task.quoteDraft = {
        repairDays,
        ...fees,
        revision: randomUUID(),
        solution: required(payload.solution, 'solution'),
        discount: money(Number(details.discount ?? 0)),
      };
      return;
    }
    saveRepairQuote(task, details, fees, input.pricedMaterials);
    details.state = 'repair_quote';
  } else if (action === 'complete') {
    if (records(details.additions).some((item) => item.status === 'pending')) {
      throw new ConflictException('请等待客户确认增项。');
    }
    const plannedDays = Number(task.repairDays ?? 1);
    if (plannedDays !== 1 || details.state === 'rectification') {
      const repairLogs = records(task.repairLogs);
      if (repairLogs.length < plannedDays || !repairLogs.some((log) => log.date === repairDate())) {
        throw new ConflictException('请补齐计划施工天数和当天的施工记录。');
      }
    }
    if (document(details.materialSelection).status === 'pending')
      throw new ConflictException('请等待客户确认材料清单');
    if (!incoming.length)
      throw new BadRequestException('After photos are required.');
    if ((task.kind === 'repair' || task.quote) && document(task.quote).status !== 'confirmed')
      throw new ConflictException('Customer must confirm the quote first.');
    photos.after = [...strings(photos.after), ...incoming];
    photos.oldPart = [...strings(photos.oldPart), ...strings(payload.oldPartPhotos)];
    task.status = 'waiting_confirm';
    task.completedAt = new Date().toISOString();
    task.worksheet = {
      ...document(task.worksheet),
      signedBy: String(payload.signedBy ?? task.customerName ?? ''),
      signedAt: new Date().toISOString(),
      status: 'completed',
    };
    if (!input.canHandover) return;
    beginHandover(details);
  } else if (action === 'log') {
    const description = required(payload.description, 'description');
    const afterPhotos = strings(payload.afterPhotos);
    if (!incoming.length || !afterPhotos.length) {
      throw new BadRequestException('请上传当天维修前和维修后的照片。');
    }
    const date = repairDate();
    const repairLogs = records(task.repairLogs).filter((log) => log.date !== date);
    task.repairLogs = [...repairLogs, { date, description, beforePhotos: incoming, afterPhotos }];
  } else if (action === 'addition') {
    const kind = payload.kind;
    if (kind !== 'service' && kind !== 'material') {
      throw new BadRequestException('请选择服务或材料增项。');
    }
    const amount = money(payload.amount);
    if (amount <= 0) throw new BadRequestException('增项金额必须大于零。');
    const addition = {
      id: randomUUID(),
      name: text(required(payload.name, 'name')),
      catalogId: payload.catalogId,
      quantity: payload.quantity,
      unitPrice: payload.unitPrice,
      kind,
      amount,
      reason: text(required(payload.reason, 'reason')),
      description: text(String(payload.reason)),
      photos: incoming,
      skillMatched: true,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    task.additions = [...records(task.additions), addition];
    details.additions = task.additions;
  } else if (action === 'unable') {
    const reason = required(payload.reason, 'reason');
    if (!incoming.length) throw new BadRequestException('Attach photos of the problem.');
    const reportedAt = new Date().toISOString();
    task.unableReport = {
      reason: text(reason),
      photos: incoming,
      photoCount: incoming.length,
      reportedAt,
    };
    details.unableReview = {
      status: 'pending', reason, photos: incoming, reportedAt, dueAt: reviewDeadline(),
    };
    task.status = 'unable';
  } else if (action === 'design') {
    if (task.phase !== 'design' || details.contractSigned !== true || details.designConfirmed === true) {
      throw new ConflictException('请在签约后的设计任务上传设计图。');
    }
    const files = strings(payload.files).filter(file => file.trim());
    const existing = strings(details.designFiles ?? task.designFiles);
    if (!files.length) throw new BadRequestException('Attach a design file.');
    if (existing.length + files.length > 8) {
      throw new BadRequestException('最多上传 8 张设计图。');
    }
    task.designFiles = [...existing, ...files];
    details.designFiles = task.designFiles;
    task.status = 'waiting_confirm';
    task.completedAt = new Date().toISOString();
    details.state = 'design_confirm';
  } else if (action === 'survey') {
    task.surveyResult = {
      diagnosis: text(required(payload.diagnosis, 'diagnosis')),
      materials: text(required(payload.materials, 'materials')),
      estimatedPrice: money(payload.estimatedPrice),
      submittedAt: new Date().toISOString(),
    };
    // The survey alone does not finish the visit. A priced report must still be submitted.
  } else throw new BadRequestException('Unknown action.');
}

function beginHandover(details: Document) {
  if (orderPaymentNodes(details).length) {
    const unpaid = records(details.payments).some((payment) =>
      ['first', 'material'].includes(String(payment.id)) &&
      ['scheduled', 'pending'].includes(String(payment.status)),
    );
    if (unpaid) throw new ConflictException('Complete the earlier payments before handover.');
  }
  details.state = details.type === 'renovation' ? 'acceptance' : 'repair_acceptance';
}
