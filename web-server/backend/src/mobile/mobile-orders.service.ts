import { readServiceWorkflow } from '../services/service-workflow';
import { servicePaymentNodes, scheduledPayments } from '../services/service-payment-nodes';
import { hasPendingPayment, releasePayment } from './mobile-payment-plan';
import { snapshotOrderCommission } from '../services/order-commission';
import { computeServiceSplit, readCommission } from '../services/service-commission';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { MobileAccount, Order, OrderStatus, PaymentMethod, Prisma, ServiceCategory } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { orderServiceSkills } from '../common/utils/order-skills';
import { loadTechnicianStats, syncTechnicianStats } from '../technicians/technician-stats';
import { AssurePayClient, PAYMENT_CURRENCY } from './assure-pay-client';
import { MobileCatalogService } from './mobile-catalog.service';
import { customerOrderTimeline } from './customer-order-timeline';
import { geocodeChinaAddress, resolveOrderDestination } from './mobile-amap-geocode';
import { clearArrival, coordinates, readArrival, serviceAddress } from './mobile-arrival';
import { archiveSurvey, constructionAssignments, constructionTeamComplete, serviceTeamIds, orderForWorker } from './construction-team';
import { applyTechnicianCredit } from '../technicians/technician-credit';
import { parseReview, reviewTargets } from './order-reviews';
import { CANCELLATION_FEE_ID, cancellationSettlement, requestedRefund } from './mobile-cancellation';
import { effectiveWarrantyUntil, isWithinWarranty } from './mobile-warranty';
import { scheduleRework } from './after-sales-rework';
import { activeClaim, customerTicket } from './after-sale-tickets';
import { pushOrderNotification } from './mobile-notification';
import { mobileOrderState } from './mobile-order-state';
import { isReviewDue, reviewUnableOrder } from './mobile-order-deadlines';
import { bookingCenter } from './mobile-service-coverage';
import {
  quotePaymentSchedule, quotePricing, redeemQuoteCoupon, refreshCouponValidity,
} from './mobile-quote-pricing';
import { storeImages, storeImagesDeep } from './mobile-uploads';
import {
  isMembershipCardPurchase, isMembershipCardRedemption, issueMembershipCard,
  membershipCardCreditPayment, membershipCardName, membershipCardServices,
  redeemMembershipCard, releaseMembershipCardInventory, reverseMembershipCardRedemption,
} from './membership-card-ledger';
import {
  Document,
  document,
  json,
  money,
  page,
  records,
  required,
  strings,
  text,
} from './mobile.utils';

function bookingAppointment(value: unknown, urgent: boolean) {
  const date = new Date(typeof value === 'string' ? value : '');
  const start = date.getTime();
  const now = Date.now();
  const hour = 3_600_000;
  const day = 24 * hour;
  const malaysiaOffset = 8 * hour;
  const midnight = Math.floor((now + malaysiaOffset) / day) * day - malaysiaOffset;
  // Only the exact start of the open MYT window may be in the past.
  // Older clients can still send a specific future appointment time.
  const window = 8 * hour;
  const currentStart = midnight + Math.floor((now - midnight) / window) * window;
  if (!Number.isFinite(start) || (start <= now && start !== currentStart)) {
    throw new BadRequestException({
      code: 'booking_future_appointment_required',
      message: 'Choose an appointment window that has not ended.',
    });
  }
  if (urgent && start >= midnight + day) {
    throw new BadRequestException({
      code: 'booking_urgent_today_only',
      message: 'Priority service is only available for today in Malaysia.',
    });
  }
  return date;
}

function prepareConstruction(details: Document, task: Document, technicianId: number | null): Document | null {
  if (task.phase === 'construction') return null;
  const renovation = details.type === 'renovation';
  if (renovation) {
    if (details.state !== 'construction' || details.designConfirmed !== true ||
        details.contractSigned !== true || details.materialConfirmed !== true) return null;
  } else if (details.state !== 'repairing' || document(task.quote).status !== 'confirmed') {
    return null;
  }
  const surveyArchive = archiveSurvey(task, technicianId);
  details.surveyCheckinAt = document(surveyArchive?.checkin ?? task.checkin).at ?? details.surveyCheckinAt;
  return {
    phase: 'construction',
    status: renovation ? 'todo' : 'doing',
    quote: task.quote,
    repairDays: task.repairDays ?? 1,
    materialSelection: task.materialSelection,
    designFiles: task.designFiles,
    ...(!renovation ? { checkin: task.checkin, verification: task.verification } : {}),
    surveyArchive,
    designArchive: task.phase === 'design' ? {
      logs: task.logs, checkin: task.checkin, completedAt: task.completedAt,
    } : undefined,
  };
}

function reopenForRework(task: Document, report: Document): Document {
  const worksheet = document(task.worksheet);
  return {
    ...task,
    status: 'doing',
    acceptanceIssue: report,
    completedAt: undefined,
    repairDays: 1,
    repairLogs: [],
    repairPhotos: undefined,
    photos: { before: strings(document(task.photos).before), during: [], after: [], oldPart: [] },
    ...(Object.keys(worksheet).length ? {
      worksheet: { ...worksheet, status: 'open', signedAt: undefined, signedBy: '' },
    } : {}),
  };
}

const ACCEPTANCE_STATES = ['acceptance', 'repair_acceptance'];
const ACCEPTANCE_ISSUES = ['unresolved', 'material', 'cleanup', 'damage', 'other'];

function finalPaymentLocked(details: Document) {
  return !details.acceptedAt && details.state !== 'completed';
}

function acceptanceLabels(data: Document) {
  const localized = document(data.localizedContent);
  return Object.fromEntries(['acceptanceItems', 'acceptanceIssueOptions'].map(field => {
    const row = document(localized[field]);
    const labels = strings(data[field]).map((zh, index) => {
      const read = (locale: string) => Array.isArray(row[locale]) ? String(row[locale][index] ?? '') : '';
      return [zh, { zh, 'zh-TW': read('zh-TW'), en: read('en'), ms: read('ms') }];
    });
    return [field, Object.fromEntries(labels)];
  }));
}

async function orderAcceptanceLabels(database: Pick<PrismaService, 'serviceItem'>, details: Document) {
  const id = Number(details.serviceId);
  if (details.acceptanceLabels || !Number.isSafeInteger(id) || id <= 0) return details.acceptanceLabels;
  const service = await database.serviceItem.findUnique({ where: { id }, select: { mobileData: true } });
  return acceptanceLabels(document(service?.mobileData));
}

async function orderAcceptanceItems(
  database: Pick<PrismaService, 'serviceItem'>,
  details: Document,
  field: 'acceptanceItems' | 'acceptanceIssueOptions' = 'acceptanceItems',
): Promise<string[]> {
  if (Array.isArray(details[field])) return strings(details[field]);
  const serviceId = Number(details.serviceId);
  if (!Number.isSafeInteger(serviceId) || serviceId <= 0) return [];
  const service = await database.serviceItem.findUnique({
    where: { id: serviceId },
    select: { mobileData: true },
  });
  return strings(document(service?.mobileData)[field]);
}

@Injectable()
export class MobileOrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly deadlineLogger = new Logger(MobileOrdersService.name);
  private deadlineTimer?: ReturnType<typeof setInterval>;
  private scanningDeadlines = false;

  onModuleInit() {
    this.deadlineTimer = setInterval(() => void this.processDeadlines(), 5000);
    this.deadlineTimer.unref();
    void this.processDeadlines();
  }

  onModuleDestroy() {
    clearInterval(this.deadlineTimer);
  }

  private async processDeadlines() {
    if (this.scanningDeadlines) return;
    this.scanningDeadlines = true;
    try {
      const now = new Date().toISOString();
      const due = await this.prisma.$queryRaw<Array<{ id: number; orderNo: string; customerId: string | null; unable: boolean }>>`
        SELECT id, order_no AS "orderNo", customer_id AS "customerId",
               mobile_data->'unableReview'->>'status' = 'pending' AS unable
        FROM orders
        WHERE status = 'PROCESSING' AND (
          (mobile_data->'unableReview'->>'status' = 'pending'
            AND mobile_data->'unableReview'->>'dueAt' <= ${now})
          OR (customer_id IS NOT NULL AND mobile_data->>'state' = 'repair_quote'
            AND mobile_data->>'quoteConfirmBy' <= ${now}
            AND (mobile_data->'unableReview'->>'status') IS DISTINCT FROM 'pending')
        )
        ORDER BY updated_at, id LIMIT 50
      `;
      for (const row of due) {
        try {
          if (row.unable) {
            await this.prisma.$transaction(async (transaction) => {
              const order = await this.lockOrder(transaction, row.orderNo);
              await reviewUnableOrder(transaction, order, { decision: 'approved', actor: 'System', automatic: true });
            });
          } else if (row.customerId) {
            await this.prisma.$transaction(async (tx) => {
              const order = await this.lockOrder(tx, row.orderNo);
              const details = document(order.mobileData);
              if (order.status !== 'PROCESSING' || !order.customerId || details.state !== 'repair_quote' ||
                  !isReviewDue(details.quoteConfirmBy) || document(details.unableReview).status === 'pending') return;
              delete details.quoteConfirmBy;
              await tx.order.update({ where: { id: order.id }, data: { mobileData: json(details) } });
              await pushOrderNotification(order.customerId, {
                code: 'repair_quote_reminder', title: '报价待确认',
                body: '请查看勘测报告和报价，确认后才会继续服务。', orderNo: order.orderNo,
              }, tx);
            });
          }
        } catch (error) {
          this.deadlineLogger.warn(`Unable to process order deadline ${row.id}: ${String(error)}`);
        }
      }
    } catch (error) {
      this.deadlineLogger.error('Order deadline check failed.', error);
    } finally {
      this.scanningDeadlines = false;
    }
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: MobileCatalogService,
    private readonly payments: AssurePayClient,
  ) {}

  private async teamProfiles(order: Order) {
    const ids = serviceTeamIds(order);
    if (!ids.length) return [];
    const profiles = ids.length === 1
      ? [await this.prisma.technician.findUnique({ where: { id: ids[0] } })]
      : await this.prisma.technician.findMany({ where: { id: { in: ids } } });
    const [stats, requiredSkills] = await Promise.all([
      loadTechnicianStats(this.prisma, ids),
      orderServiceSkills(this.prisma, order),
    ]);
    const relevant = new Set(requiredSkills.map(skill => skill.trim().toLowerCase()));
    return ids.flatMap(id => {
      const person = profiles.find(entry => entry?.id === id);
      if (!person) return [];
      return [{
        id: String(id), name: person.name, phone: person.phone,
        rating: stats.get(id)?.rating ?? 0, jobs: stats.get(id)?.orderCount ?? 0,
        skills: person.skills.filter(skill => relevant.has(skill.trim().toLowerCase())).map(text),
      }];
    });
  }

  async view(
    order: Order,
    accountState?: Document,
    serviceIcons?: Awaited<ReturnType<MobileCatalogService['orderServiceIcons']>>,
  ): Promise<Document> {
    const centerId = Number(document(order.mobileData).centerId);
    const center = await this.prisma.businessCenter.findFirst({
      where: { city: order.city, ...(Number.isSafeInteger(centerId) && centerId > 0 ? { id: centerId } : {}) },
    });
    const technicians = await this.teamProfiles(order);
    const {
      serviceSplit: _serviceSplit, crewSettlements: _crewSettlements, checkinApprovals: _checkinApprovals, serviceWorkflow: _serviceWorkflow,
      rejectedTechnicians: _rejectedTechnicians, lastWorkerRejection: _lastWorkerRejection,
      ...details
    } = document(order.mobileData);
    if (details.afterSale) {
      const { reworkVisits: _visits, ...claim } = document(details.afterSale);
      if (claim.decision === 'REWORK' && claim.status === 'PROCESSING' && technicians.length > 1) {
        claim.technicianName = technicians.map(person => person.name).join('、');
      }
      details.afterSale = claim;
    }
    const task = document(order.taskData);
    const state = mobileOrderState(order);
    const warrantyUntil = state === 'completed' && details.acceptedAt && details.warrantyUntil
      ? effectiveWarrantyUntil(details, await this.catalog.warranty(String(details.serviceId ?? ''), order.category))
      : details.warrantyUntil;
    let pricing: ReturnType<typeof quotePricing> | undefined;
    if (state === 'repair_quote' && task.quote) {
      if (!accountState && order.customerId) {
        const customer = await this.prisma.mobileAccount.findUnique({
          where: { id: order.customerId },
          select: { state: true },
        });
        accountState = await refreshCouponValidity(this.prisma, document(customer?.state));
      }
      pricing = quotePricing(document(task.quote), details, accountState ?? {});
      if (isMembershipCardRedemption(order)) {
        const credit = money(Number(records(details.payments).find((line) => line.method === 'membership_card')?.originalAmount ?? 0));
        pricing = { ...pricing, payable: money(Math.max(0, pricing.payable - credit)) };
      }
    }
    return {
      type: 'repair',
      serviceId: '',
      cover: 'wrench',
      photos: [],
      additions: [],
      designConfirmed: false,
      materialConfirmed: false,
      photoWall: { user: [], before: [], during: [], after: [] },
      ...details,
      logs: customerOrderTimeline(details, task, order.technicianName),
      warrantyUntil,
      serviceIcon: serviceIcons?.get(order.id),
      reviewTargets: reviewTargets(order),
      ...(pricing ? {
        repairQuote: {
          ...document(details.repairQuote),
          payable: pricing.payable,
          discount: pricing.discount,
          couponId: pricing.coupon?.id,
          couponOptions: pricing.options,
          beforeCoupon: pricing.gross,
          couponLocked: pricing.locked,
        },
      } : {}),
      acceptanceLabels: ACCEPTANCE_STATES.includes(String(state))
        ? await orderAcceptanceLabels(this.prisma, details) : details.acceptanceLabels,
      acceptanceItems: ACCEPTANCE_STATES.includes(String(state))
        ? await orderAcceptanceItems(this.prisma, details)
        : strings(details.acceptanceItems),
      acceptanceIssueOptions: ACCEPTANCE_STATES.includes(String(state))
        ? await orderAcceptanceItems(this.prisma, details, 'acceptanceIssueOptions')
        : strings(details.acceptanceIssueOptions),
      designFiles: strings(details.designFiles ?? task.designFiles).filter(file => file.trim()),
      payments: records(details.payments).map((line) =>
        line.status === 'scheduled' || line.status === 'skipped' ||
        (line.id === 'final' && line.status === 'pending' && finalPaymentLocked(details))
          ? { ...line, stageStatus: line.status === 'pending' ? 'scheduled' : line.status, status: 'released' }
          : line,
      ),
      id: order.orderNo,
      status: order.status,
      serviceName: text(order.serviceName),
      state,
      amount: Number(order.amount),
      centerId: String(center?.id ?? ''),
      centerName: text(center?.name ?? order.city),
      createdAt: order.createdAt.toISOString(),
      scheduledAt: order.scheduledAt?.toISOString() ?? '',
      address: order.address,
      contactName: order.customerName,
      contactPhone: order.phone,
      cancellationSettlement: await cancellationSettlement(this.prisma, order),
      checkInTime: document(task.checkin).at,
      technicians, technician: technicians[0],
    };
  }

  async detail(id: string, customerId: string) {
    if (id.startsWith('ticket-')) {
      const row = await this.prisma.managementRecord.findFirst({
        where: { module: 'after-sales', id: id.slice(7) },
      });
      const original = row && await this.find(String(document(row.data).orderNo), customerId);
      const ticket = row && original && customerTicket(row, original);
      if (!ticket) throw new NotFoundException('Ticket not found.');
      if (!original || ticket.afterSale.decision !== 'REWORK') return ticket;
      const technicians = await this.teamProfiles(original);
      if (ticket.afterSale.status === 'PROCESSING' && technicians.length > 1) {
        ticket.afterSale.technicianName = technicians.map(person => person.name).join('、');
      }
      return { ...ticket, technicians, technician: technicians[0] };
    }
    const order = await this.find(id, customerId);
    return this.view(order, undefined, await this.catalog.orderServiceIcons([order]));
  }

  async find(id: string, customerId: string) {
    const order = await this.prisma.order.findFirst({ where: { orderNo: id, customerId } });
    if (!order) throw new NotFoundException('Order not found.');
    return order;
  }

  async arrival(account: MobileAccount, id: string) {
    const order = await this.find(id, account.id);
    const lead = order.technicianId ? orderForWorker(order, order.technicianId) : null;
    const arrival = lead ? await readArrival(this.prisma, lead) : { active: false, position: null };
    if (!arrival.position) return { ...arrival, destination: null };

    return { ...arrival, destination: await resolveOrderDestination(order, account.state) };
  }

  async list(account: MobileAccount, filter?: string) {
    const rows = await this.prisma.order.findMany({
      where: { customerId: account.id },
      orderBy: { createdAt: 'desc' },
    });
    if (filter === 'after_sale') {
      const byNumber = new Map(rows.map((order) => [order.orderNo, order]));
      const tickets = await this.prisma.managementRecord.findMany({
        where: { module: 'after-sales', OR: rows.map(({ orderNo }) => ({
          data: { path: ['orderNo'], equals: orderNo },
        })) },
        orderBy: { createdAt: 'desc' },
      });
      const items = tickets.flatMap((row) => {
        const order = byNumber.get(String(document(row.data).orderNo));
        const item = order && customerTicket(row, order);
        return item ? [item] : [];
      });
      return page(items);
    }
    const accountState = rows.some((row) => mobileOrderState(row) === 'repair_quote')
      ? await refreshCouponValidity(this.prisma, document(account.state))
      : document(account.state);
    const serviceIcons = await this.catalog.orderServiceIcons(rows);
    const items = await Promise.all(rows.map((row) => this.view(row, accountState, serviceIcons)));
    const groups: Record<string, string[]> = {
      confirmation: ['plan_confirm', 'design_confirm', 'material_confirm', 'repair_quote'],
      pay: ['pay_first'],
      service: [
        'construction',
        'repairing',
        'repair_dispatched',
        'acceptance',
        'repair_acceptance',
        'rectification',
      ],
      completed: ['completed'],
      cancelled: ['cancelled', 'refund_pending'],
    };
    return page(
      items.filter(
        (item) => {
          if (item.state === 'design_confirm' && !strings(item.designFiles).length &&
              (filter === 'confirmation' || filter === 'service')) return filter === 'service';
          const awaitingAddition = (item.state === 'repairing' || item.state === 'construction') &&
            records(item.additions).some((addition) => addition.status === 'pending');
          if (awaitingAddition && (filter === 'confirmation' || filter === 'service')) {
            return filter === 'confirmation';
          }
          const awaitingDispatch = item.state === 'repair_pending' &&
            item.status !== OrderStatus.PROCESSING && !item.technician;
          if (filter === 'todo') return awaitingDispatch;
          if (filter === 'service' && item.state === 'repair_pending') return !awaitingDispatch;
          return !filter || !groups[filter] || groups[filter].includes(String(item.state)) ||
            (ACCEPTANCE_STATES.includes(String(item.state)) &&
              ((filter === 'pay' && Boolean(item.acceptedAt) && hasPendingPayment(item)) ||
               (filter === 'confirmation' && !item.acceptedAt)));
        },
      ),
    );
  }

  async create(account: MobileAccount, input: Document) {
    if (input.type === 'membership_card_purchase') return this.purchaseMembershipCard(account, input);
    const service = await this.catalog.service(required(input.serviceId, 'serviceId'));
    const accountState = document(account.state);
    const house = records(accountState.houses).find((item) => item.id === input.houseId);
    if (!house) {
      throw new BadRequestException({
        code: 'booking_address_required',
        message: 'Add a service address first.',
      });
    }
    const [item, centers] = await Promise.all([
      this.prisma.serviceItem.findUniqueOrThrow({ where: { id: Number(service.id) } }),
      this.catalog.centers(),
    ]);
    const center = bookingCenter({
      address: house,
      centers,
      serviceCities: item.cities,
      preferredId: service.centerId,
    });
    if (!center) {
      throw new BadRequestException({
        code: 'booking_address_outside_coverage',
        message: 'Address is outside this service center city.',
      });
    }
    const scheduledAt = bookingAppointment(input.scheduledAt, input.urgent === true);
    const contactName = typeof input.contactName === 'string' ? input.contactName.trim() : '';
    const contactPhone = typeof input.contactPhone === 'string' ? input.contactPhone.trim() : '';
    if (!contactName || !contactPhone) {
      throw new BadRequestException({
        code: 'booking_contact_required',
        message: 'Enter a contact name and phone number.',
      });
    }
    const address = serviceAddress(house);
    if (contactName.length > 64 || contactPhone.length > 24 || address.length > 200 || center.city.length > 32 ||
        [contactName, contactPhone, address].some(value => value.includes('\0'))) {
      throw new BadRequestException('Contact or service address exceeds the allowed length.');
    }
    const serviceData = document(item.mobileData);
    const workflow = readServiceWorkflow(serviceData);
    const urgentCalloutFee = input.urgent === true ? workflow.urgentCalloutFee : 0;
    const amount = money(Number(item.basePrice) + urgentCalloutFee);
    const orderNo = `HMF-${Date.now()}-${randomUUID().slice(0, 6)}`;
    // 预约照片先落盘，数据库里只保留 /uploads/... 相对路径
    const photoPaths = await storeImages(strings(input.photos), `orders/${orderNo}`);

    const isRenovation = serviceData.businessType === 'RENOVATION' ||
      (!serviceData.businessType && service.categoryId === 'renovation');
    const commissionRule = isRenovation ? readCommission(serviceData) : null;
    if (commissionRule) {
      const split = computeServiceSplit(commissionRule, amount, undefined, 0, true);
      if (split.platformAmount < 0) throw new BadRequestException('服务分账金额超过订单总额');
      // Keep the rule on the order so later quote changes use the original service terms.
      serviceData.initialManagerSplit = split;
    }
    const paymentPlan = servicePaymentNodes(
      serviceData.paymentNodes, isRenovation ? 'RENOVATION' : 'REPAIR',
    );
    const details: Document = {
      serviceCountryCode: house.countryCode,
      serviceLocation: coordinates(house) ?? await geocodeChinaAddress(address, house),
      paymentPlan,
      acceptanceLabels: acceptanceLabels(serviceData),
      acceptanceItems: strings(serviceData.acceptanceItems),
      acceptanceIssueOptions: strings(serviceData.acceptanceIssueOptions),
      serviceWorkflow: {
        urgentCalloutFee,
        inspectionItems: workflow.inspectionItems,
        quoteRecommendations: workflow.quoteRecommendations,
      },
      centerId: center.id,
      serviceId: service.id,
      type: isRenovation ? 'renovation' : 'repair',
      ...(isRenovation ? { serviceSplit: serviceData.initialManagerSplit } : {}),
      ...(commissionRule ? { commissionRule } : {}),
      state: 'repair_pending',
      cover: service.icon,
      urgent: input.urgent === true,
      notes: typeof input.notes === 'string' ? input.notes : '',
      photos: photoPaths,
      subtotal: amount,
      payments: paymentPlan.length
        ? scheduledPayments(paymentPlan, amount)
        : [{ id: 'service', name: text('Service fee'), amount, status: 'pending' }],
      additions: [],
      logs: [],
      photoWall: { user: photoPaths, before: [], during: [], after: [] },
    };
    const cardId = typeof input.membershipCardId === 'string' ? input.membershipCardId : '';
    const order = await this.prisma.$transaction(async (transaction) => {
      const redemption = cardId ? await redeemMembershipCard({
        transaction, cardId, customerId: account.id, serviceId: item.id, orderNo,
      }) : null;
      if (redemption) {
        details.paymentMethod = 'membership_card';
        details.membershipCard = redemption;
        details.payments = [membershipCardCreditPayment(amount)];
      }
      return transaction.order.create({ data: {
        orderNo,
        customerId: account.id,
        customerName: contactName,
        phone: contactPhone,
        serviceName: item.name,
        category: item.category,
        city: center.city,
        address,
        amount,
        managerDispatch: isRenovation,
        scheduledAt,
        mobileData: json(details),
      } });
    });

    await this.prisma.$transaction((tx) => pushOrderNotification(account.id, {
      code: 'order_submitted',
      title: 'Order submitted',
      body: 'Your booking has been received. We are arranging a technician for you.',
      orderNo: order.orderNo,
    }, tx));
    return this.view(order);
  }

  async myMembershipCards(account: MobileAccount, language = 'en') {
    const cards = await this.prisma.customerMembershipCard.findMany({
      where: { customerId: account.id }, orderBy: { createdAt: 'desc' },
    });
    const ids = [...new Set(cards.flatMap((card) => membershipCardServices(card.services).map((entry) => entry.serviceId)))];
    const names = new Map((await this.prisma.serviceItem.findMany({
      where: { id: { in: ids } }, select: { id: true, name: true },
    })).map((service) => [service.id, service.name]));
    return cards.map((card) => ({
      id: card.id, templateId: card.templateId, name: membershipCardName(card.names, language),
      kind: card.kind, totalUses: card.totalUses, remainingUses: card.remainingUses,
      services: membershipCardServices(card.services).map((entry) => ({
        ...entry, name: names.get(entry.serviceId) ?? `#${entry.serviceId}`,
      })), status: card.status,
      expiresAt: card.expiresAt?.toISOString() ?? '', purchaseOrderNo: card.purchaseOrderNo,
    }));
  }

  async purchaseMembershipCard(account: MobileAccount, input: Document) {
    this.payments.ensureConfigured();
    const templateId = Number(input.cardId);
    if (!Number.isSafeInteger(templateId) || templateId <= 0) throw new BadRequestException('Invalid membership card.');
    const orderNo = `HMF-${Date.now()}-${randomUUID().slice(0, 6)}`;
    const order = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM membership_cards WHERE id = ${templateId} FOR UPDATE`;
      const card = await transaction.membershipCard.findUnique({ where: { id: templateId } });
      if (!card || !card.published) throw new BadRequestException('Membership card is unavailable.');
      const services = membershipCardServices(card.services);
      if (!services.length) throw new BadRequestException('Membership card has no services.');
      if (card.stock === 0) throw new BadRequestException('Membership card is sold out.');
      if (card.purchaseLimit != null) {
        const purchased = await transaction.customerMembershipCard.count({ where: { customerId: account.id, templateId } });
        const pending = await transaction.order.count({ where: {
          customerId: account.id, status: OrderStatus.AWAITING_PAYMENT,
          mobileData: { path: ['templateId'], equals: templateId },
        } });
        if (purchased + pending >= card.purchaseLimit) throw new BadRequestException('Membership card purchase limit reached.');
      }
      if (card.stock != null) await transaction.membershipCard.update({ where: { id: templateId }, data: { stock: { decrement: 1 } } });
      const name = membershipCardName(card.names, 'zh').slice(0, 64);
      const amount = money(card.priceCents / 100);
      const snapshot = { templateId, names: card.names, kind: card.kind, validityDays: card.validityDays,
        totalUses: card.totalUses, priceCents: card.priceCents, services,
        rules: card.rules, terms: card.terms };
      return transaction.order.create({ data: {
        orderNo, customerId: account.id, customerName: String(document(account.profile).name ?? account.phone).slice(0, 64),
        phone: account.phone ?? '', serviceName: name, category: ServiceCategory.APPLIANCE,
        city: '', address: '', amount, status: OrderStatus.AWAITING_PAYMENT,
        mobileData: json({ type: 'membership_card_purchase', state: 'pay_first', templateId,
          cardSnapshot: snapshot, inventoryReserved: card.stock != null,
          payments: [{ id: 'membership-card', name: text(name), amount, status: 'pending' }], logs: [] }),
      } });
    });
    return this.view(order);
  }

  async action(account: MobileAccount, id: string, body: Document) {
    if (id.startsWith('ticket-')) {
      if (!['schedule_after_sale', 'cancel_after_sale', 'resolve_after_sale'].includes(String(body.action))) {
        throw new BadRequestException('Invalid ticket action.');
      }
      const ticket = await this.prisma.managementRecord.findFirst({ where: { module: 'after-sales', id: id.slice(7) } });
      if (!ticket) throw new NotFoundException('Ticket not found.');
      const order = await this.find(String(document(ticket.data).orderNo), account.id);
      if (!customerTicket(ticket, order)) throw new NotFoundException('Ticket not found.');
      await this.action(account, order.orderNo, { ...body, payload: { ...document(body.payload), ticketId: ticket.id } });
      return this.detail(id, account.id);
    }
    if (body.action === 'pay') {
      return this.pay(account, id, document(body.payload).returnToApp === true);
    }
    if (body.action === 'cancel') return this.cancel(account, id, body);

    const preview = await this.find(id, account.id);
    if (body.action === 'request_after_sale') {
      const details = document(preview.mobileData);
      assertAfterSaleAvailable(preview, details);
      const policy = await this.catalog.warranty(String(details.serviceId ?? ''), preview.category);
      assertAfterSaleAvailable(preview, { ...details, warrantyUntil: effectiveWarrantyUntil(details, policy) });
    }
    // 售后照片统一落盘，数据库只保存 /uploads/... 相对路径
    const actionBody =
      body.action === 'request_after_sale'
        ? ((await storeImagesDeep(body, `orders/${preview.orderNo}/after-sale`)) as Document)
        : body.action === 'reject_work'
          ? { ...body, payload: {
            ...document(body.payload),
            photos: await storeImages(
              strings(document(body.payload).photos),
              'orders/' + preview.orderNo + '/acceptance',
            ),
          } }
          : body;
    const warranty = body.action === 'accept_work'
      ? await this.catalog.warranty(String(document(preview.mobileData).serviceId ?? ''), preview.category)
      : { days: 0, terms: '' };
    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM orders WHERE order_no = ${id} FOR UPDATE`;
      const order = await transaction.order.findFirst({
        where: { orderNo: id, customerId: account.id },
      });
      if (!order) throw new NotFoundException('Order not found.');
      assertCustomerActionStage(order, String(actionBody.action));
      const previousState = mobileOrderState(order);
      const details = document(order.mobileData);
      if (actionBody.action === 'request_after_sale') {
        const policy = await this.catalog.warranty(String(details.serviceId ?? ''), order.category);
        details.warrantyUntil = effectiveWarrantyUntil(details, policy);
      }
      const task = document(order.taskData);
      if (activeClaim(details) &&
          !['schedule_after_sale', 'cancel_after_sale', 'resolve_after_sale'].includes(String(actionBody.action))) {
        throw new ConflictException('An after-sales request is active.');
      }
      if (document(details.unableReview).status === 'pending') {
        throw new ConflictException('The repair cancellation is awaiting review.');
      }
      const previousCouponId = details.couponId;
      const confirmsQuote = actionBody.action === 'approve_quote';
      const updatesAccount = confirmsQuote || actionBody.action === 'sign_contract';
      if (updatesAccount) {
        await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      }
      const storedAccountState = document(updatesAccount
        ? (await transaction.mobileAccount.findUniqueOrThrow({ where: { id: account.id } })).state
        : account.state);
      const accountState = confirmsQuote
        ? await refreshCouponValidity(transaction, storedAccountState)
        : storedAccountState;
      if (details.cancellationFeePending === true) {
        throw new ConflictException('Cancellation is awaiting payment.');
      }
      if (actionBody.action === 'accept_work') {
        details.acceptanceItems = await orderAcceptanceItems(transaction, details);
      }
      if (actionBody.action === 'reject_work') {
        details.acceptanceIssueOptions = await orderAcceptanceItems(transaction, details, 'acceptanceIssueOptions');
      }
      if (actionBody.action === 'schedule_after_sale') {
        await scheduleRework(transaction, order, details, document(actionBody.payload));
      }
      if (actionBody.action === 'decline_repair' && isMembershipCardRedemption(order)) {
        Object.assign(details, await reverseMembershipCardRedemption(transaction, order));
      }
      const change = customerAction({
        order,
        details,
        task,
        body: actionBody,
        warranty,
        accountState,
      });
      if (confirmsQuote && details.couponId && !previousCouponId) {
        await redeemQuoteCoupon(transaction, accountState, String(details.couponId), order.orderNo);
      }

      // 售后申请同步生成后台客服工单，并把工单号写回订单
      if (actionBody.action === 'request_after_sale') {
        const payload = document(actionBody.payload);
        const afterSale = document(details.afterSale);
        const record = await transaction.managementRecord.create({
          data: {
            module: 'after-sales',
            data: json({
              name: `售后工单 ${order.orderNo}`,
              customerId: account.id,
              orderNo: order.orderNo,
              customerName: order.customerName,
              phone: order.phone,
              address: order.address,
              serviceName: order.serviceName,
              city: order.city,
              type: payload.type === 'other' ? 'AFTER_SALE' : 'WARRANTY',
              issueType: String(payload.type ?? 'other'),
              issue: String(afterSale.reason ?? ''),
              photos: strings(afterSale.photos),
              status: 'OPEN',
              stage: 1,
              handler: '',
              sla: '24h response / 48h handling / 72h closure',
              timeline: [
                {
                  at: new Date().toISOString(),
                  node: '用户报修',
                  note: 'Customer submitted the request from the app.',
                },
              ],
            }),
          },
        });
        details.afterSale = { ...afterSale, ticketId: record.id };
      }

      if (actionBody.action === 'accept_work' &&
          change.status === OrderStatus.COMPLETED && order.status !== OrderStatus.COMPLETED) {
        details.serviceSplit = await snapshotOrderCommission(transaction, {
          ...order,
          amount: change.amount ?? order.amount,
          mobileData: json(details),
          taskData: json(task),
        });
      }

      const nextTask = details.state !== previousState
        ? prepareConstruction(details, task, order.technicianId)
        : null;
      const needsDesign = actionBody.action === 'sign_contract' && details.type === 'renovation' &&
        details.designConfirmed !== true && !strings(details.designFiles).length;
      const needsDispatch = needsDesign || Boolean(nextTask && details.type === 'renovation');
      const designTask = needsDesign ? {
        phase: 'design',
        status: 'todo',
        quote: task.quote,
        repairDays: task.repairDays,
        materialSelection: task.materialSelection,
        surveyArchive: archiveSurvey(task, order.technicianId),
      } : null;
      const updated = await transaction.order.update({
        where: { id: order.id },
        data: {
          ...change,
          ...(needsDispatch ? { status: OrderStatus.PENDING, technicianId: null, technicianName: null } : {}),
          mobileData: json(details),
          taskData: json(nextTask ?? designTask ?? task),
        },
      });
      if (actionBody.action === 'reject_work') {
        await clearArrival(transaction, order);
      } else if (needsDispatch && order.technicianId) {
        await syncTechnicianStats(transaction, order.technicianId);
      }

      // 保存报价用券结果或局改合同状态。
      if (updatesAccount) {
        await transaction.mobileAccount.update({
          where: { id: account.id },
          data: { state: json(accountState) },
        });
      }

      if (actionBody.action === 'cancel_after_sale' || actionBody.action === 'resolve_after_sale') {
        const afterSale = document(details.afterSale);
        const ticketId = String(afterSale.ticketId ?? '');
        const ticket = await transaction.managementRecord.findFirst({
          where: {
            module: 'after-sales',
            ...(ticketId ? { id: ticketId } : { data: { path: ['orderNo'], equals: order.orderNo } }),
          },
          orderBy: { createdAt: 'desc' },
        });
        if (afterSale.decision === 'REWORK' && (!ticket || document(ticket.data).orderNo !== order.orderNo ||
            document(ticket.data).status !== 'PROCESSING' || document(ticket.data).reworkStatus !== afterSale.reworkStatus)) {
          throw new ConflictException('The ticket has changed.');
        }
        if (ticket && String(document(ticket.data).status) !== 'DONE') {
          const data = document(ticket.data);
          const cancelled = afterSale.status === 'CANCELLED';
          const at = String(cancelled ? afterSale.cancelledAt : afterSale.resolvedAt);
          const note = cancelled ? 'Customer cancelled the request from the app.' :
            'Customer confirmed the issue was resolved.';
          await transaction.managementRecord.update({
            where: { id: ticket.id, updatedAt: ticket.updatedAt },
            data: {
              data: json({
                ...data,
                status: 'DONE',
                ...(cancelled ? { cancelled: true, cancelledAt: at } : { resolvedAt: at, stage: data.decision === 'REWORK' ? 5 : 8 }),
                timeline: [
                  ...records(data.timeline),
                  {
                    at,
                    node: cancelled ? '已取消' : '售后完结',
                    note,
                  },
                ],
              }),
            },
          });
        }
      }

      return { order: updated, action: String(actionBody.action) };
    });

    return this.view(result.order);
  }

  private async lockOrder(transaction: Prisma.TransactionClient, id: string, customerId?: string) {
    await transaction.$queryRaw`SELECT id FROM orders WHERE order_no = ${id} FOR UPDATE`;
    const order = await transaction.order.findFirst({ where: { orderNo: id, customerId } });
    if (!order) throw new NotFoundException('Order not found.');
    return order;
  }

  async pay(account: MobileAccount, id: string, returnToApp = false) {
    this.payments.ensureConfigured();
    const checkout = await this.prisma.$transaction(async (transaction) => {
      const order = await this.lockOrder(transaction, id, account.id);
      const details = document(order.mobileData);
      const cardPurchase = isMembershipCardPurchase(order);
      const state = mobileOrderState(order);
      const cancellationDue = details.cancellationFeePending === true;
      if (!cancellationDue && (order.status === 'CANCELLED' || (!cardPurchase && !['pay_first', 'construction', 'repairing',
        'material_confirm', 'acceptance', 'repair_acceptance', 'completed'].includes(String(state))))) {
        throw new BadRequestException('This order is not ready for payment.');
      }
      if (!cancellationDue && ACCEPTANCE_STATES.includes(String(state)) && finalPaymentLocked(details)) {
        throw new BadRequestException('Confirm acceptance before paying the balance.');
      }
      if (!cardPurchase && !cancellationDue && details.type === 'renovation' && details.designConfirmed !== true) {
        throw new BadRequestException('请确认设计图后再支付首付款。');
      }
      if (!cardPurchase && !cancellationDue && details.type === 'renovation' && details.contractNo && details.contractSigned !== true) {
        throw new BadRequestException('Sign the service contract before payment.');
      }
      const entries = records(details.payments)
        .filter((entry) => entry.status === 'pending' &&
          (entry.id !== 'final' || !finalPaymentLocked(details)) &&
          (!cancellationDue || entry.id === CANCELLATION_FEE_ID))
        .map((entry) => ({ id: entry.id, amount: entry.amount }));
      const amount = money(entries.reduce((sum, entry) => sum + Number(entry.amount), 0));
      if (amount <= 0 || entries.some((entry) => typeof entry.id !== 'string' ||
          typeof entry.amount !== 'number' || !Number.isFinite(entry.amount))) {
        throw new BadRequestException('No valid payment is pending.');
      }
      return transaction.mobilePaymentCheckout.create({
        data: { invoice: 'HF-' + randomBytes(15).toString('hex').slice(0, 29),
          orderNo: id, amount, entries: json(entries) },
      });
    });
    const returnUrl = returnToApp
      ? 'homfixuser://order/' + encodeURIComponent(checkout.orderNo)
      : undefined;
    const checkoutUrl = await this.payments.checkout({
      invoice: checkout.invoice,
      amount: Number(checkout.amount),
      customerId: account.id,
      returnUrl: returnToApp ? this.payments.appReturnUrl(checkout.orderNo) : undefined,
    });
    const token = new URL(checkoutUrl).searchParams.get('token');
    if (token) {
      await this.prisma.mobilePaymentCheckout.update({
        where: { invoice: checkout.invoice },
        data: { entries: json({ lines: checkout.entries, token }) },
      });
    }
    return { checkoutUrl, ...(returnUrl ? { returnUrl } : {}) };
  }

  async confirmPayment(body: Document) {
    const payment = this.payments.verifyPaid(body);
    const checkout = await this.prisma.mobilePaymentCheckout.findUnique({
      where: { invoice: payment.invoiceNo },
    });
    if (!checkout) throw new NotFoundException('Payment checkout not found.');
    if (checkout.payUnique === payment.payUnique) return { code: 0, message: 'ok' };

    const amount = Number(checkout.amount);
    if (payment.payCurrency !== PAYMENT_CURRENCY) {
      const token = document(checkout.entries).token;
      if (typeof token !== 'string' || !token) {
        throw new BadRequestException('Cross-currency payment requires reconciliation.');
      }
      await this.payments.verifyCheckoutPaid(token, checkout.invoice, amount, payment);
    }

    await this.prisma.$transaction(async (transaction) => {
      const order = await this.lockOrder(transaction, checkout.orderNo);
      const current = await transaction.mobilePaymentCheckout.findUniqueOrThrow({
        where: { invoice: payment.invoiceNo },
      });
      if (payment.payCurrency === PAYMENT_CURRENCY && payment.payAmount !== Number(current.amount)) {
        throw new ConflictException('Payment amount does not match checkout.');
      }
      if (current.payUnique === payment.payUnique) return;
      if (current.payUnique || order.status === 'CANCELLED') {
        throw new ConflictException('Payment requires reconciliation.');
      }
      await this.recordPayment({ transaction, order, checkout: current, payment: { ...payment, payAmount: amount } });
    });
    return { code: 0, message: 'ok' };
  }

  private async recordPayment(input: {
    transaction: Prisma.TransactionClient;
    order: Order;
    checkout: { invoice: string; entries: Prisma.JsonValue };
    payment: ReturnType<AssurePayClient['verifyPaid']>;
  }) {
    const { transaction, order, checkout, payment } = input;
    const previousState = mobileOrderState(order);
    const details = document(order.mobileData);
    const entries = records(document(checkout.entries).lines ?? checkout.entries);
    const lines = records(details.payments);
    const expected = new Map(entries.map((entry) => [entry.id, entry.amount]));
    const paid = lines.filter((entry) => entry.status === 'pending' &&
      expected.has(entry.id) && expected.get(entry.id) === entry.amount);
    if (!paid.length || paid.length !== entries.length) {
      throw new ConflictException('Order charges changed during checkout.');
    }
    const channel = payment.payMethod.toLowerCase();
    const method = channel === 'stripe' ? PaymentMethod.CARD :
      channel === 'fpx' ? PaymentMethod.FPX : PaymentMethod.EWALLET;
    const receiptNo = checkout.invoice;
    const paidAt = new Date();
    await transaction.mobilePaymentCheckout.update({
      where: { invoice: checkout.invoice }, data: { payUnique: payment.payUnique },
    });
    await transaction.payment.create({ data: {
      receiptNo, orderNo: order.orderNo, customerName: order.customerName,
      amount: payment.payAmount, method, status: 'SUCCESS', paidAt,
    } });
    details.payments = lines.map((entry) => paid.includes(entry)
      ? { ...entry, status: 'paid', paidAt: paidAt.toISOString(), receiptNo } : entry);
    details.paidAt = paidAt.toISOString();
    details.receiptNo = receiptNo;
    details.paymentMethod = method;
    if (isMembershipCardPurchase(order)) {
      await issueMembershipCard(transaction, order, paidAt);
      details.state = 'completed';
      details.issuedAt = paidAt.toISOString();
      await transaction.order.update({ where: { id: order.id }, data: {
        status: OrderStatus.COMPLETED, mobileData: json(details),
      } });
      return;
    }
    const cancellationPaid = paid.some((entry) => entry.id === CANCELLATION_FEE_ID);
    if (cancellationPaid) {
      details.cancellationFeePending = false;
      details.cancelledAt = paidAt.toISOString();
      details.state = 'cancelled';
    } else if (!hasPendingPayment(details)) {
      if (previousState === 'pay_first') {
        details.state = details.type === 'renovation' ? 'material_confirm' : 'repairing';
      } else if (previousState === 'material_confirm' && details.materialConfirmed === true) {
        details.state = 'construction';
      }
    }
    details.logs = [{
      id: randomUUID(), time: paidAt.toISOString(),
      code: 'payment_received', receiptNo,
      actor: 'Assure Pay', text: text(`Payment received (${receiptNo})`), type: 'success',
    }, ...records(details.logs)];
    const completingAcceptance = !cancellationPaid && Boolean(details.acceptedAt) &&
      ACCEPTANCE_STATES.includes(String(previousState)) && !hasPendingPayment(details);
    const task = document(order.taskData);
    if (completingAcceptance) {
      details.state = 'completed';
      task.status = 'done';
      details.serviceSplit = await snapshotOrderCommission(transaction, {
        ...order, mobileData: json(details), taskData: json(task),
      });
    }
    const nextTask = !completingAcceptance && !cancellationPaid && details.state !== previousState
      ? prepareConstruction(details, document(order.taskData), order.technicianId)
      : null;
    const needsDispatch = nextTask && details.type === 'renovation';
    await transaction.order.update({
      where: { id: order.id },
      data: {
        mobileData: json(details),
        ...(nextTask ? { taskData: json(nextTask) } : {}),
        ...(completingAcceptance ? { status: OrderStatus.COMPLETED, taskData: json(task) } : {}),
        ...(needsDispatch ? { status: OrderStatus.PENDING, technicianId: null, technicianName: null } : {}),
        ...(cancellationPaid ? {
          status: OrderStatus.CANCELLED,
          taskData: json({ ...document(order.taskData), status: 'rejected' }),
        } : {}),
      },
    });
    if ((cancellationPaid || needsDispatch || completingAcceptance) && order.technicianId) {
      await syncTechnicianStats(transaction, order.technicianId);
    }
    if (order.customerId) await pushOrderNotification(order.customerId, {
      code: 'payment_success',
      title: 'Payment successful',
      body: `We received ${payment.payAmount.toFixed(2)} for ${order.serviceName}.`,
      params: { amount: payment.payAmount.toFixed(2), receipt: receiptNo },
      orderNo: order.orderNo,
    }, transaction);
  }

  /** 自主取消：派单前免费取消；师傅到场后不可自助取消 */
  async cancel(account: MobileAccount, id: string, body: Document) {
    const updated = await this.prisma.$transaction(async (transaction) => {
      const order = await this.lockOrder(transaction, id, account.id);
      if (isMembershipCardPurchase(order)) {
        if (order.status !== OrderStatus.AWAITING_PAYMENT) throw new ConflictException('Paid membership card cannot be cancelled here.');
        if (await transaction.mobilePaymentCheckout.findFirst({ where: { orderNo: id } })) {
          throw new ConflictException('Payment checkout exists. Contact support to cancel.');
        }
        const details = await releaseMembershipCardInventory(transaction, order);
        details.state = 'cancelled';
        return transaction.order.update({ where: { id: order.id }, data: {
          status: OrderStatus.CANCELLED, mobileData: json(details),
        } });
      }
      if (activeClaim(order.mobileData)) throw new ConflictException('Withdraw the after-sales request instead.');
      if (order.status !== 'PENDING' && order.status !== 'PROCESSING') {
        throw new BadRequestException('This order can no longer be cancelled.');
      }

      const details = document(order.mobileData);
      if (isMembershipCardRedemption(order)) {
        const reversed = await reverseMembershipCardRedemption(transaction, order);
        Object.assign(details, reversed);
      }
      if (document(order.taskData).checkin || details.surveyCheckinAt || details.contractSigned ||
          details.acceptedAt || !['repair_pending', 'repair_dispatched'].includes(String(mobileOrderState(order)))) {
        throw new ConflictException('Service has already started. Contact support to cancel.');
      }
      if (details.state === 'after_sale') throw new ConflictException('Withdraw the after-sales request instead.');
      if (details.cancellationFeePending === true) return order;
      if (document(details.unableReview).status === 'pending') {
        throw new ConflictException('The repair cancellation is awaiting review.');
      }
      if (await transaction.mobilePaymentCheckout.findFirst({
        where: { orderNo: id, payUnique: null },
      })) {
        throw new ConflictException('An online payment is pending. Contact support to cancel.');
      }

      const { paid, visitFee } = await cancellationSettlement(transaction, order);
      const payload = document(body.payload);
      const now = new Date().toISOString();
      const reason = required(payload.reason ?? 'Cancelled by customer.', 'reason').slice(0, 200);
      const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 1000) : '';
      const owesVisitFee = paid === 0 && visitFee > 0;
      details.cancelReason = reason;
      details.cancelNote = note;
      details.cancellationFee = visitFee;
      details.payments = records(details.payments).map((line) =>
        line.status === 'pending' || line.status === 'scheduled'
          ? { ...line, status: 'skipped' }
          : line,
      );

      if (paid > 0) {
        details.refundRequest = {
          status: 'pending',
          amount: requestedRefund(payload, paid),
          paidAmount: paid,
          requestedAt: now,
          reason,
          note,
        };
      }
      if (owesVisitFee) {
        details.cancellationFeePending = true;
        details.payments = [...records(details.payments), {
          id: CANCELLATION_FEE_ID, name: text('Call-out fee'), amount: visitFee, status: 'pending',
        }];
      } else {
        details.state = paid > 0 ? 'refund_pending' : 'cancelled';
        details.cancelledAt = now;
      }

      details.logs = [{
        id: randomUUID(), time: now, type: 'warning',
        actor: order.customerName,
        text: text(owesVisitFee ? 'Cancellation awaiting payment' : 'Order cancelled by customer'),
      }, ...records(details.logs)];
      await clearArrival(transaction, order);
      return transaction.order.update({
        where: { id: order.id },
        data: {
          ...(owesVisitFee ? {} : { status: OrderStatus.CANCELLED }),
          mobileData: json(details),
          taskData: json({ ...document(order.taskData), status: 'rejected' }),
        },
      });
    });
    if (updated.technicianId && updated.status === OrderStatus.CANCELLED) {
      await syncTechnicianStats(this.prisma, updated.technicianId);
    }
    return this.view(updated);
  }

  async review(account: MobileAccount, id: string, body: Document) {
    const order = await this.find(id, account.id);
    if (order.status !== 'COMPLETED')
      throw new BadRequestException('Complete the order before reviewing.');
    const structured = body.service !== undefined;
    const service = parseReview(structured ? body.service : { rating: body.rating, comment: body.review });
    const updated = await this.prisma.$transaction(async (transaction) => {
      const current = await this.lockOrder(transaction, order.orderNo, account.id);
      if (current.status !== 'COMPLETED') {
        throw new BadRequestException('Complete the order before reviewing.');
      }
      const details = document(current.mobileData);
      if (details.reviewBundle || details.reviewedAt) throw new ConflictException('This order has already been reviewed.');
      const reviewPhotos = await storeImages(strings(body.photos), `orders/${order.orderNo}`);
      const targets = reviewTargets(current);
      const input = document(body.people);
      if (Object.keys(input).some((id) => !targets.some((target) => String(target.id) === id))) {
        throw new BadRequestException('Review target did not participate in this order.');
      }
      if (structured && targets.some(({ id }) => !Object.hasOwn(input, id))) {
        throw new BadRequestException('Rate each order participant before submitting.');
      }
      const people = Object.fromEntries(structured
        ? targets.filter(({ id }) => Object.hasOwn(input, id)).map(({ id }) => [id, parseReview(input[id])])
        : []);
      const result = await transaction.order.update({
        where: { id: current.id },
        data: {
          mobileData: json({
            ...details, rating: service.rating, review: service.comment, reviewPhotos,
            ...(structured ? { reviewBundle: { service, people, anonymous: body.anonymous === true } } : {}),
            reviewedAt: new Date().toISOString(),
          }),
        },
      });
      const reviews = structured ? Object.entries(people) : current.technicianId
        ? [[String(current.technicianId), service] as const] : [];
      for (const [personId, person] of reviews) {
        if (person.rating === 5 && !details.reviewedAt) {
          await applyTechnicianCredit(transaction, {
            technicianId: Number(personId), event: 'USER_5_STAR_REVIEW',
            source: current.orderNo, orderNo: current.orderNo, reason: person.comment.slice(0, 500),
          });
        }
        await syncTechnicianStats(transaction, Number(personId));
      }
      return result;
    });
    return this.view(updated);
  }

  /** 写入客户消息中心，App 按 code 渲染对应语言文案 */

}

function recordStatus(details: Document): string {
  return records(details.payments).some((entry) => entry.status === 'paid') ? 'paid' : 'pending';
}

function assertAfterSaleAvailable(order: Order, details: Document): void {
  if (order.status !== 'COMPLETED') throw new BadRequestException('Order is not completed.');
  if (activeClaim(details)) {
    throw new BadRequestException('An after-sales request is already in progress.');
  }
  if (!isWithinWarranty(details.warrantyUntil)) {
    throw new BadRequestException({
      code: 'warranty_expired',
      message: 'The warranty period has ended.',
    });
  }
}

function assertCustomerActionStage(order: Order, action: string) {
  const details = document(order.mobileData);
  const state = String(mobileOrderState(order));
  const allowedStates: Record<string, string[]> = {
    approve_quote: ['repair_quote'], decline_repair: ['repair_quote'],
    sign_contract: ['pay_first'],
    approve_addition: ['repairing', 'construction'], reject_addition: ['repairing', 'construction'],
    confirm_selected_materials: ['repair_dispatched', 'repair_quote', 'material_confirm', 'construction', 'repairing'],
  };

  if (Object.hasOwn(allowedStates, action) &&
      (order.status !== OrderStatus.PROCESSING || !allowedStates[action].includes(state))) {
    throw new ConflictException('The order is no longer in the expected stage.');
  }
  if (action === 'sign_contract' && details.type !== 'renovation') {
    throw new ConflictException('Only renovation orders require a contract.');
  }
  // Renovations can await construction dispatch while the customer confirms materials.
  if (action === 'confirm_material' &&
      (!['PENDING', 'PROCESSING'].includes(order.status) || details.type !== 'renovation' ||
        !details.contractSigned || !details.designConfirmed)) {
    throw new ConflictException('Materials are not awaiting confirmation.');
  }
}

function customerAction(input: {
  order: Order;
  details: Document;
  task: Document;
  body: Document;
  warranty: { days: number; terms: string };
  accountState: Document;
}): Prisma.OrderUpdateInput {
  const { order, details, task, body, warranty, accountState } = input;
  const payload = document(body.payload);
  const change: Prisma.OrderUpdateInput = {};
  if (body.action === 'reschedule') {
    if (order.status !== 'PENDING')
      throw new BadRequestException('Only unassigned orders can be rescheduled.');
    change.scheduledAt = bookingAppointment(required(payload.scheduledAt, 'scheduledAt'), details.urgent === true);
  } else if (body.action === 'approve_quote') {
    if (details.state !== 'repair_quote' || order.status === 'CANCELLED')
      throw new BadRequestException('No quote awaiting approval.');
    const quote = document(task.quote);
    if (quote.revision && payload.revision !== quote.revision) {
      throw new ConflictException('The quote has changed. Refresh the order and confirm again.');
    }
    const selection = payload.couponSelection;
    if (selection !== undefined && selection !== null && typeof selection !== 'string') {
      throw new BadRequestException('Invalid coupon selection.');
    }
    const { gross, discount, payable: total, coupon } =
      quotePricing(quote, details, accountState, selection);
    details.discount = discount;
    if (coupon) {
      details.couponId = coupon.id;
      details.couponName = String(coupon.code ?? '');
    }
    change.amount = total;
    const confirmedAt = new Date().toISOString();
    task.quote = { ...quote, status: 'confirmed', confirmedAt };
    if (details.type !== 'renovation') details.repairConfirmedAt = confirmedAt;
    delete details.quoteConfirmBy;
    const materialSelection = document(details.materialSelection);
    if (materialSelection.bundledWithQuote === true && materialSelection.status === 'pending') {
      const confirmed = { ...materialSelection, status: 'confirmed', confirmedAt };
      details.materialSelection = confirmed;
      task.materialSelection = confirmed;
    }
    details.quoteAmount = gross;
    const cardCredit = isMembershipCardRedemption(order)
      ? money(Math.min(total, Number(records(details.payments).find((line) => line.method === 'membership_card')?.originalAmount ?? 0)))
      : 0;
    const payments = quotePaymentSchedule(details, money(total - cardCredit));
    const repairPayment = payments.find((payment) => payment.id === 'repair');
    if (repairPayment) repairPayment.status = total > 0 ? 'pending' : 'skipped';
    details.payments = cardCredit > 0 ? [membershipCardCreditPayment(cardCredit), ...payments] : payments;
    const firstDue = details.type !== 'renovation' &&
      (repairPayment ? total > 0 : releasePayment(details, 'first'));

    if (details.type === 'renovation') {
      const contractNo = `HT-${order.orderNo.replace(/[^0-9]/g, '').slice(-10)}`;
      details.contractNo = contractNo;
      details.contractSigned = false;
      details.state = 'pay_first';
      const contracts = records(accountState.contracts).filter(
        (entry) => entry.id !== contractNo,
      );
      contracts.unshift({
        id: contractNo,
        orderId: order.orderNo,
        title: text('Home service electronic contract'),
        partyA: order.customerName,
        partyB: text('Homfix Service Center'),
        amount: total,
        signDate: new Date().toISOString(),
        pages: 3,
        status: 'pending',
        summary: [
          text('Service scope, quote breakdown and acceptance criteria are attached to the order.'),
          text(`Contract amount RM ${total.toFixed(2)}.`),
          text(`Warranty: ${warranty.days} days from acceptance.`),
          text('Disputes are handled through the platform customer service workflow.'),
        ],
      });
      accountState.contracts = contracts;
    } else {
      details.state = firstDue ? 'pay_first' : 'repairing';
    }
  } else if (body.action === 'sign_contract') {
    if (!details.contractNo) throw new BadRequestException('No contract to sign.');
    if (details.contractSigned === true)
      throw new BadRequestException('Contract is already signed.');
    details.contractSigned = true;
    details.contractSignedAt = new Date().toISOString();
    details.contractSignature = String(payload.signature ?? order.customerName);
    if (details.designConfirmed !== true) {
      details.state = 'design_confirm';
    } else {
      releasePayment(details, 'first');
      details.state = hasPendingPayment(details) ? 'pay_first' : 'material_confirm';
    }
    accountState.contracts = records(accountState.contracts).map((entry) =>
      String(entry.id) === String(details.contractNo)
        ? {
            ...entry,
            status: 'signed',
            signDate: new Date().toISOString(),
            signedBy: String(payload.signature ?? order.customerName),
          }
        : entry,
    );
  } else if (body.action === 'accept_work' || body.action === 'reject_work') {
    const team = constructionAssignments(task);
    if (order.status !== OrderStatus.PROCESSING || task.status !== 'waiting_confirm' ||
        !finalPaymentLocked(details) || !ACCEPTANCE_STATES.includes(String(details.state)) ||
        (Object.keys(team).length && !constructionTeamComplete(team))) {
      throw new BadRequestException('Work is not awaiting acceptance.');
    }
    if (body.action === 'reject_work') {
      const type = required(payload.type, 'type');
      const reason = required(payload.reason, 'reason').trim();
      const configured = strings(details.acceptanceIssueOptions);
      const available = configured.length ? configured : ACCEPTANCE_ISSUES;
      if (!available.includes(type) || !reason || reason.length > 2000) {
        throw new BadRequestException('Choose an issue and describe it in up to 2000 characters.');
      }
      const report = {
        type, reason, photos: strings(payload.photos).slice(0, 6), submittedAt: new Date().toISOString(),
      };
      details.acceptanceRejections = [report, ...records(details.acceptanceRejections)];
      details.state = 'rectification';
      const previousCycle: Document = { ...task, technicianId: order.technicianId, technicianName: order.technicianName };
      delete previousCycle.previousAcceptanceWork;
      task.previousAcceptanceWork = [...records(task.previousAcceptanceWork), previousCycle];
      Object.assign(task, reopenForRework(task, report), { phase: 'construction' });
      if (Object.keys(team).length) {
        task.constructionAssignments = Object.fromEntries(
          Object.entries(team).map(([id, assignment]) => [id, assignment.status === 'rejected' ? assignment : reopenForRework(assignment, report)]),
        );
      }
    } else {
      const checked = new Set(strings(payload.checkedItems));
      if (!strings(details.acceptanceItems).every((item) => checked.has(item))) {
        throw new BadRequestException('Confirm all acceptance items first.');
      }
      const accepted = new Date();
      details.acceptedAt = accepted.toISOString();
      details.warrantyDays = warranty.days;
      if (warranty.days > 0) {
        const expiresAt = new Date(accepted.getTime() + warranty.days * 86400000);
        details.warrantyUntil = expiresAt.toISOString();
      } else {
        delete details.warrantyUntil;
      }
      details.warrantyTerms = warranty.terms;
      releasePayment(details, 'final');
      if (!hasPendingPayment(details)) {
        task.status = 'done';
        details.state = 'completed';
        change.status = OrderStatus.COMPLETED;
      }
    }
  } else if (body.action === 'confirm_design') {
    if (!['PENDING', 'PROCESSING'].includes(order.status) || details.type !== 'renovation' ||
        mobileOrderState(order) !== 'design_confirm')
      throw new BadRequestException('No design awaiting confirmation.');
    if (!strings(details.designFiles ?? task.designFiles).filter(file => file.trim()).length) {
      throw new BadRequestException('请先上传设计图。');
    }
    if (details.type === 'renovation' && details.contractSigned !== true) {
      throw new BadRequestException('请先签署合同。');
    }
    if (details.designConfirmed === true) throw new ConflictException('设计图已确认。');
    details.designFiles = strings(details.designFiles ?? task.designFiles).filter(file => file.trim());
    details.designConfirmed = true;
    if (task.phase === 'design' && order.technicianId) {
      details.reviewDesigner ??= { id: order.technicianId, name: order.technicianName };
      task.status = 'done';
      task.completedAt = new Date().toISOString();
    }
    releasePayment(details, 'first');
    details.state = hasPendingPayment(details) ? 'pay_first' : 'material_confirm';
  } else if (body.action === 'confirm_selected_materials') {
    const selection = document(details.materialSelection);
    if (order.status !== OrderStatus.PROCESSING || selection.status !== 'pending' ||
        typeof payload.selectionId !== 'string' || selection.id !== payload.selectionId) {
      throw new ConflictException('材料清单已更新或无法确认，请刷新订单');
    }
    if (selection.bundledWithQuote === true) {
      throw new ConflictException('请在确认维修报价时一并确认材料。');
    }
    const confirmed = { ...selection, status: 'confirmed', confirmedAt: new Date().toISOString() };
    details.materialSelection = confirmed;
    task.materialSelection = confirmed;
  } else if (body.action === 'confirm_material') {
    if (mobileOrderState(order) !== 'material_confirm' || details.materialConfirmed === true) {
      throw new BadRequestException('No materials awaiting confirmation.');
    }
    details.materialConfirmed = true;
    details.state = releasePayment(details, 'material') ? 'material_confirm' : 'construction';
  } else if (body.action === 'approve_addition' || body.action === 'reject_addition') {
    const additions = records(details.additions);
    const addition = additions.find(
      (entry) => entry.id === payload.additionId && entry.status === 'pending',
    );
    if (!addition) throw new BadRequestException('Pending addition not found.');
    addition.status = body.action === 'approve_addition' ? 'approved' : 'rejected';
    if (addition.status === 'approved') {
      const extra = money(addition.amount);
      change.amount = Number(order.amount) + extra;
      // 增项确认后生成尾款，支付时与原有待付项合并
      details.payments = [
        ...records(details.payments),
        {
          id: `addition-${String(addition.id)}`,
          name: addition.name ?? text('Additional work'),
          amount: extra,
          status: 'pending',
        },
      ];
    }
    details.additions = additions;
    task.additions = additions;
  } else if (body.action === 'request_after_sale') {
    assertAfterSaleAvailable(order, details);
    const reason = String(payload.reason ?? '').trim();
    if (!reason) throw new BadRequestException('Describe the issue.');
    details.state = 'completed';
    details.afterSale = {
      status: 'OPEN',
      type: String(payload.type ?? 'other'),
      reason,
      photos: strings(payload.photos),
      requestedAt: new Date().toISOString(),
    };
    change.status = OrderStatus.COMPLETED;
  } else if (body.action === 'schedule_after_sale') {
    // The appointment and assignment were saved under this order's row lock.
    if (document(details.afterSale).reworkStatus !== 'SCHEDULED') {
      throw new ConflictException('The visit was not scheduled.');
    }
  } else if (body.action === 'cancel_after_sale' || body.action === 'resolve_after_sale') {
    const afterSale = document(details.afterSale);
    if (!activeClaim(details))
      throw new BadRequestException('No active after-sales request.');
    if (afterSale.decision === 'REWORK' && (payload.ticketId !== afterSale.ticketId ||
        (body.action === 'resolve_after_sale' && afterSale.reworkStatus !== 'COMPLETED'))) {
      throw new ConflictException('The visit is not ready for acceptance.');
    }
    if (afterSale.refundStatus === 'PENDING' || (payload.ticketId && payload.ticketId !== afterSale.ticketId)) {
      throw new ConflictException('The after-sales request cannot be closed at this time.');
    }
    const now = new Date().toISOString();
    details.afterSale = {
      ...afterSale,
      ...(body.action === 'cancel_after_sale'
        ? { status: 'CANCELLED', cancelledAt: now }
        : { status: 'RESOLVED', resolvedAt: now }),
    };
    details.state = 'completed';
    change.status = OrderStatus.COMPLETED;
  } else if (body.action === 'decline_repair') {
    if (details.state !== 'repair_quote')
      throw new BadRequestException('No quote awaiting approval.');
    const visitFee = money(Number(document(task.quote).visitFee ?? 0));
    delete details.quoteConfirmBy;
    change.amount = visitFee;
    if (!visitFee) change.status = OrderStatus.CANCELLED;
    details.state = visitFee > 0 ? 'pay_first' : 'cancelled';
    details.cancellationFee = visitFee;
    details.cancellationFeePending = visitFee > 0;
    task.status = 'rejected';
    task.quote = { ...document(task.quote), status: 'rejected' };
    details.payments = records(details.payments).map((line) =>
      ['pending', 'scheduled'].includes(String(line.status)) ? { ...line, status: 'skipped' } : line);
    if (visitFee > 0) {
      details.payments = [...records(details.payments),
        { id: CANCELLATION_FEE_ID, name: text('Call-out fee'), amount: visitFee, status: 'pending' }];
    }
  } else {
    throw new BadRequestException('Unknown action.');
  }
  const logs = records(details.logs);
  logs.unshift({
    id: randomUUID(),
    time: new Date().toISOString(),
    actor: order.customerName,
    text: text(String(body.action)),
    type: 'info',
  });
  details.logs = logs;
  return change;
}
