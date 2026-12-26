import {
  All,
  Body,
  Controller,
  ForbiddenException,
  Headers,
  Param,
  Query,
  Req,
  NotFoundException,
} from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { MobileAutoDispatchService } from './mobile-auto-dispatch.service';
import { MobileAndroidPush } from './mobile-android-push';
import { RateLimitService } from '../auth/rate-limit.service';
import { isLoginSandbox } from '../auth/security-config';
import { MobileAuthService } from './mobile-auth.service';
import { MobileCatalogService } from './mobile-catalog.service';
import { MobileOrdersService } from './mobile-orders.service';
import { WorkerPayoutAccountService } from './worker-payout-account.service';
import { MobileWorkerService } from './mobile-worker.service';
import { MobilePersonalService } from './mobile-personal.service';
import { MobileLearningService } from './mobile-learning.service';
import { MobileDiagnosisService } from './mobile-diagnosis.service';
import { Document, document, records, phoneNumber, required } from './mobile.utils';
import { MembershipCardsService } from '../management/membership-cards.service';
import { MessageRemindersService } from '../management/message-reminders.service';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { workerIdentity } from '../technicians/worker-roles';
import { orderServiceSkills } from '../common/utils/order-skills';
import { skillMatched } from '../common/utils/skills';
import { mobileOrderState } from './mobile-order-state';
import { loadTechnicianStats } from '../technicians/technician-stats';
import type { Order } from '@prisma/client';

function managerOrderView(order: Order) {
  const details = document(order.mobileData);
  const task = document(order.taskData);
  return {
    id: order.id, orderNo: order.orderNo, serviceName: order.serviceName,
    customerName: order.customerName, customerPhone: order.phone,
    city: order.city, address: order.address, status: order.status,
    orderState: mobileOrderState(order), amount: Number(order.amount),
    scheduledAt: order.scheduledAt?.toISOString() ?? null,
    notes: String(details.notes ?? ''),
    phase: String(task.phase ?? 'survey'), taskStatus: String(task.status ?? ''),
    technicianId: order.technicianId, technicianName: order.technicianName,
    managerInvitationPending: details.managerInvitation === 'pending' && !['COMPLETED', 'CANCELLED'].includes(order.status),
    constructionAssignments: document(task.constructionAssignments),
    createdAt: order.createdAt.toISOString(),
  };
}
@Public()
@Controller('mobile')
export class MobileController {
  constructor(
    private readonly auth: MobileAuthService,
    private readonly androidPush: MobileAndroidPush,
    private readonly catalog: MobileCatalogService,
    private readonly orders: MobileOrdersService,
    private readonly worker: MobileWorkerService,
    private readonly payout: WorkerPayoutAccountService,
    private readonly autoDispatch: MobileAutoDispatchService,
    private readonly personal: MobilePersonalService,
    private readonly learning: MobileLearningService,
    private readonly diagnosis: MobileDiagnosisService,
    private readonly limits: RateLimitService,
    private readonly membershipCards: MembershipCardsService,
    private readonly reminders: MessageRemindersService,
    private readonly prisma: PrismaService,
    private readonly managerOrders: OrdersService,
  ) {}

  @All('*path')
  async dispatch(
    @Req() request: Request,
    @Body() rawBody: unknown,
    @Query() query: Document,
    @Param('path') rawPath: string | string[],
    @Headers('authorization') authorization?: string,
  ): Promise<unknown> {
    const path = Array.isArray(rawPath) ? rawPath : rawPath.split('/');
    const route = path.join('/');
    const method = request.method;
    const body = document(rawBody);
    if (method === 'POST') {
      if (route === 'auth/otp/send') {
        if (!isLoginSandbox()) await this.limits.otp(request, phoneNumber(body.phone));
        return this.auth.sendOtp(body);
      }
      if (['auth/login', 'auth/register', 'auth/worker-login'].includes(route)) {
        const kind = route === 'auth/worker-login' ? 'worker' : 'customer';
        const register = route === 'auth/register';
        const id = body.mode === 'email' && !register ? required(body.email, 'email') : phoneNumber(body.phone);
        return this.limits.login(request.ip, kind + ':' + id, () => this.auth.login(body, kind, register));
      }
      if (route === 'auth/account-recovery') return this.personal.requestRecovery(body, request.ip);
    }
    const account = await this.auth.authenticate(authorization);
    if (route === 'notification-device' && (method === 'PUT' || method === 'DELETE')) {
      return this.androidPush.device(account, body, method === 'DELETE');
    }
    if (method === 'GET' && route === 'auth/email-change/status')
      return this.auth.emailChangeStatus(account);
    if (method === 'POST') {
      if (/^auth\/(email|phone)-change\/(current|new)\/send$/.test(route)) {
        await this.limits.otp(request, account.id);
      }
      if (route === 'auth/email-change/current/send' || route === 'auth/email-change/current/verify')
        return this.auth.emailChangeIdentity(account, body, path[3] === 'verify');
      if (route === 'auth/email-change/new/send' || route === 'auth/email-change/new/verify')
        return this.auth.emailChangeNew(account, body, path[3] === 'verify');
      if (route === 'auth/phone-change/current/send')
        return this.auth.sendCurrentPhoneCode(account, body.method);
      if (route === 'auth/phone-change/current/verify')
        return this.auth.verifyCurrentPhone(account, body.code, body.method);
      if (route === 'auth/phone-change/new/send') return this.auth.sendNewPhoneCode(account, body);
      if (route === 'auth/phone-change/new/verify') return this.auth.changePhone(account, body);
    }
    if (account.kind === 'worker') {
      if (route === 'auth/worker-session' && method === 'GET') return this.auth.session(account);
      if (path[0] !== 'worker') throw new ForbiddenException('Worker endpoint required.');
      if (method === 'GET' && path[1] === 'grab' && path[2]) {
        request.res?.setHeader('Cache-Control', 'no-store');
      }
      return this.workerRoute({
        account,
        method,
        path: path.slice(1),
        body,
        query,
        language: request.get('accept-language'),
      });
    }
    if (path[0] === 'worker' || route === 'auth/worker-session')
      throw new ForbiddenException('Worker account required.');
    if (method === 'POST' && ['diagnosis', 'diagnosis/transcribe', 'diagnosis/transcribe/live'].includes(route)) {
      await this.limits.diagnosis(account.id, route === 'diagnosis' ? 'ai' : 'asr');
    }
    if (method === 'POST' && route === 'diagnosis') return this.diagnosis.diagnose(body);
    if (method === 'POST' && route === 'diagnosis/transcribe') return this.diagnosis.transcribe(body);
    if (method === 'POST' && route === 'diagnosis/transcribe/live') return this.diagnosis.liveTranscription(body);
    if (method === 'POST' && route === 'quotes') return this.catalog.quote(body);
    if (method === 'POST' && path[0] === 'coupons' && path[2] === 'claim')
      return this.personal.claimCoupon(account, path[1]);
    if (method === 'GET') {
      if (route === 'membership-cards') return this.membershipCards.list(true, request.get('accept-language'));
      if (route === 'membership-cards/mine') return this.orders.myMembershipCards(account, request.get('accept-language'));
      if (route === 'auth/profile') return this.personal.profile(account);
      if (route === 'home') return this.catalog.home(account.id);
      if (route === 'categories') return this.catalog.categories();
      if (path[0] === 'centers') {
        const centers = await this.catalog.centers();
        if (!path[1]) return centers;
        const center = centers.find((entry) => entry.id === path[1]);
        if (!center) throw new NotFoundException('Center not found.');
        return center;
      }
      if (path[0] === 'services') {
        if (path[2] === 'reviews') return this.serviceReviews(path[1]);
        if (!path[1]) return this.catalog.services(query);
        const service = await this.catalog.service(path[1]);
        await this.personal.recordFootprint(account, service);
        return service;
      }
      if (path[0] === 'cases') {
        const cases = records(await this.catalog.content('cases'));
        if (!path[1]) return cases;
        const item = cases.find((entry) => entry.id === path[1]);
        if (!item) throw new NotFoundException('Case not found.');
        return item;
      }
    }
    if (path[0] === 'orders') {
      if (method === 'GET' && path.length === 3 && path[2] === 'arrival') {
        request.res?.setHeader('Cache-Control', 'no-store');
        return this.orders.arrival(account, path[1]);
      }
      if (method === 'GET')
        return path[1]
          ? this.orders.detail(path[1], account.id)
          : this.orders.list(account, String(query.filter ?? 'all'));
      if (method === 'POST' && !path[1]) return this.orders.create(account, body);
      if (method === 'POST' && path[2] === 'actions')
        return this.orders.action(account, path[1], body);
      if (method === 'POST' && path[2] === 'review')
        return this.orders.review(account, path[1], body);
      throw new NotFoundException('Endpoint not found.');
    }
    if (method === 'GET' && route === 'reminders/pending') {
      request.res?.setHeader('Cache-Control', 'no-store');
      return this.reminders.pendingFor(account, request.get('accept-language'));
    }
    if (method === 'POST' && path[0] === 'reminders' && path[2] === 'acknowledge') {
      return this.reminders.acknowledge(account, path[1], request.get('accept-language'));
    }
    if (method === 'GET' && path[0] === 'notifications') {
      await this.reminders.pendingFor(account, request.get('accept-language'));
      const current = await this.prisma.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
      return this.personal.handle({ account: current, method, path, body, query });
    }
    return this.personal.handle({ account, method, path, body, query });
  }

  private async serviceReviews(serviceId: string) {
    // 汇总所有已完成订单中的真实评分与文字评价
    return this.catalog.reviews(serviceId);
  }

  private async workerRoute(
    input: Parameters<MobileLearningService['handle']>[0] & { query: Document; language?: string },
  ): Promise<unknown> {
    const { account, method, path, body, query, language } = input;
    const [resource, id, action] = path;
    if (resource === 'manager-orders') {
      const technicianId = account.technicianId ?? -1;
      const manager = await this.prisma.technician.findUnique({ where: { id: technicianId } });
      if (!manager || manager.status !== 'AVAILABLE' || !workerIdentity(manager.role).roles.includes('manager')) {
        throw new ForbiddenException('Project manager access required.');
      }
      if (method === 'GET' && !id) {
        const orders = await this.prisma.order.findMany({ where: { managerDispatch: true, projectManagerId: technicianId },
          orderBy: { createdAt: 'desc' } });
        return orders.map(managerOrderView);
      }
      const orderId = Number(id);
      if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new ForbiddenException('Invalid order.');
      const scope = { managerDispatch: true, projectManagerId: technicianId };
      if (method === 'POST' && action === 'respond') {
        if (typeof body.accepted !== 'boolean') throw new ForbiddenException('Invalid invitation response.');
        return this.managerOrders.respondToManagerInvitation(orderId, technicianId, manager.name, body.accepted);
      }
      if (method === 'GET' && !action) {
        const order = await this.prisma.order.findFirst({ where: { id: orderId, ...scope } });
        if (!order) throw new NotFoundException('Order not found.');
        const view = managerOrderView(order);
        const ids = [...new Set([order.technicianId, ...Object.keys(view.constructionAssignments).map(Number)]
          .filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0))];
        const [requiredSkills, workers, stats, icons, customer] = await Promise.all([
          orderServiceSkills(this.prisma, order),
          this.prisma.technician.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, skills: true, role: true } }),
          loadTechnicianStats(this.prisma, ids),
          this.catalog.orderServiceIcons([order]),
          order.customerId ? this.prisma.mobileAccount.findUnique({
            where: { id: order.customerId }, select: { profile: true },
          }) : null,
        ]);
        const avatar = document(customer?.profile).avatar;
        const checkinAt = document(document(order.taskData).checkin).at;
        return { ...view, requiredSkills, serviceIcon: icons.get(order.id),
          customerAvatar: typeof avatar === 'string' ? avatar : undefined,
          checkinAt: typeof checkinAt === 'string' ? checkinAt : undefined,
          assignedWorkers: workers.map(worker => ({
          ...worker, rating: stats.get(worker.id)?.rating ?? 0, orderCount: stats.get(worker.id)?.orderCount ?? 0,
        })) };
      }
      if (method === 'GET' && action === 'candidates') {
        const order = await this.prisma.order.findFirst({ where: { id: orderId, ...scope } });
        if (!order) throw new NotFoundException('Order not found.');
        if (document(order.mobileData).managerInvitation === 'pending') {
          throw new ForbiddenException('Accept the order invitation before assigning workers.');
        }
        const design = document(order.taskData).phase === 'design';
        const required = design ? [] : await orderServiceSkills(this.prisma, order);
        const workers = await this.prisma.technician.findMany({ where: { city: order.city, status: 'AVAILABLE',
          role: { in: design ? ['DESIGNER', 'BOTH', 'DESIGNER_PM', 'ALL']
            : ['TECHNICIAN', 'BOTH', 'TECHNICIAN_PM', 'ALL'] } }, orderBy: { name: 'asc' } });
        const eligible = workers.filter(worker => worker.id !== order.projectManagerId && skillMatched(worker.skills, required));
        const stats = await loadTechnicianStats(this.prisma, eligible.map(worker => worker.id));
        return eligible.map(worker => ({
          id: worker.id, name: worker.name, skills: worker.skills, role: worker.role,
          rating: stats.get(worker.id)?.rating ?? 0, orderCount: stats.get(worker.id)?.orderCount ?? 0,
        }));
      }
      if (method === 'POST' && action === 'assign') {
        const ids = Array.isArray(body.technicianIds) ? body.technicianIds.map(Number)
          : body.technicianId == null ? [] : [Number(body.technicianId)];
        if (!ids.length || ids.length > 20 || new Set(ids).size !== ids.length ||
            ids.some(value => !Number.isSafeInteger(value) || value <= 0)) {
          throw new ForbiddenException('Invalid assignment.');
        }
        return this.managerOrders.assign(orderId, {
          technicianId: ids.length === 1 ? ids[0] : undefined,
          technicianIds: ids.length > 1 ? ids : undefined,
        }, scope, manager.name, technicianId);
      }
      if (method === 'POST' && action === 'reassign') {
        if (![body.technicianId, body.replacementId].every(value => Number.isSafeInteger(Number(value)) && Number(value) > 0)) {
          throw new ForbiddenException('Invalid assignment.');
        }
        return this.managerOrders.reassign(orderId, {
        technicianId: Number(body.technicianId), replacementId: Number(body.replacementId),
        reason: String(body.reason ?? '').trim(),
      }, scope, manager.name, technicianId);
      }
      if (method === 'POST' && action === 'withdraw') {
        if (!Number.isSafeInteger(Number(body.technicianId)) || Number(body.technicianId) <= 0) {
          throw new ForbiddenException('Invalid assignment.');
        }
        return this.managerOrders.withdrawManagerAssignment(
        orderId, Number(body.technicianId), technicianId, manager.name);
      }
      throw new ForbiddenException('Unsupported project manager action.');
    }
    if (method === 'GET' && resource === 'reminders' && id === 'pending' && path.length === 2) {
      return this.reminders.pendingFor(account, language);

    }
    if (method === 'POST' && resource === 'reminders' && action === 'acknowledge' && path.length === 3) {
      return this.reminders.acknowledge(account, id, language);
    }
    if (method === 'GET' && resource === 'notifications' && path.length === 1) {
      return this.reminders.workerNotifications(account);
    }
    if (method === 'GET' && resource === 'notifications' && id === 'unread-count') {
      return { count: await this.reminders.workerUnreadCount(account) };
    }
    if (method === 'POST' && resource === 'notifications' && id === 'read-all') {
      return this.reminders.markWorkerNotificationsRead(account, 'read-all');
    }
    if (method === 'POST' && resource === 'notifications' && action === 'read' && path.length === 3) {
      return this.reminders.markWorkerNotificationsRead(account, id);
    }
    if (resource === 'payout-account' && path.length === 1) {
      if (method === 'GET') return this.payout.read(account);
      if (method === 'PUT') return this.payout.save(account, body);
    }
    if (method === 'GET' && resource === 'profile')
      return this.worker.profile(account);
    if (method === 'PATCH' && resource === 'profile' && path.length === 1) {
      const { nickname, gender, avatar } = body;
      return this.personal.profile(account, { nickname, gender, avatar });
    }
    if (method === 'GET' && resource === 'workboard') {
      const workboard = await this.worker.workboard(account, query.role);
      return { ...document(workboard), unreadNotifications: await this.reminders.workerUnreadCount(account) };
    }
    if (resource === 'tasks') {
      if (method === 'GET' && path.length === 3 && action === 'addition-catalog') {
        return this.worker.additionCatalog(account, id, query.kind);
      }
      if (method === 'GET' && path.length === 3 && action === 'materials') {
        return this.worker.materialCatalog(account, id);
      }
      if (method === 'POST' && path.length === 3 && action === 'arrival') {
        return this.worker.arrival(account, id, body);
      }
      if (method === 'GET')
        return id
          ? this.worker.taskDetail(account, id)
          : this.worker.list(
              account,
              typeof query.status === 'string' ? query.status : undefined,
              query.role,
            );
      if (method === 'POST' && action === 'actions') return this.worker.action(account, id, body);
    }
    if (method === 'POST' && resource === 'dispatch-location')
      return this.autoDispatch.location(account, body);
    if (method === 'GET' && resource === 'dispatch-notifications')
      return this.autoDispatch.notifications(account);
    if (resource === 'grab') {
      if (method === 'GET') {
        return id ? this.worker.grabDetail(account, id, query.role) : this.worker.grab(account, undefined, query.role);
      }
      if (method === 'POST' && action === 'accept') return this.worker.acceptGrab(account, id);
      if (method === 'POST' && action === 'decline')
        return this.worker.declineGrab(account, id);
    }
    if (method === 'GET' && resource === 'credit') return this.worker.credit(account);
    if (method === 'GET' && resource === 'earnings') return this.worker.earnings(account);
    if (resource === 'real-name') {
      if (method === 'GET') return this.worker.realName(account);
      if (method === 'POST') return this.worker.submitRealName(account, body);
    }
    if (resource === 'certs') {
      if (method === 'GET') return this.worker.certs(account);
      if (method === 'POST') return this.worker.uploadCert(account, body);
    }
    if (resource === 'insurance') {
      if (method === 'GET') return this.worker.insurance(account);
      if (method === 'POST') return this.worker.submitInsurance(account, body);
    }
    if (method === 'POST' && resource === 'withdrawals') return this.worker.withdraw(account, body);
    if (method === 'GET' && resource === 'withdrawals')
      return (await this.worker.earnings(account)).withdrawals;
    if (method === 'GET' && resource === 'ratings') return this.worker.ratings(account);
    return this.learning.handle(input);
  }
}
