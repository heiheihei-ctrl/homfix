import type { AxiosInstance, AxiosRequestConfig } from 'axios';
import MockAdapter from 'axios-mock-adapter';

import { MOCK_OTP_CODE } from '@/constants/auth';
import { validReworkTime } from '@/lib/appointment-slots';
import { currentBookingStart, toIsoDate } from '@/lib/format';
import { canRequestOrderAfterSale, orderAwaitsAdditionConfirmation, waitingForDrawings } from '@/lib/orders';
import type {
  AppNotification,
  AuthSession,
  CaseStudy,
  Category,
  Contract,
  Coupon,
  CreateOrderInput,
  FootprintGroup,
  HomeData,
  House,
  LocalizedText,
  Order,
  OrderFilter,
  PageResult,
  Service,
  ServiceCenter,
  User,
} from '@/types';

import casesData from './data/cases.json';
import categoriesData from './data/categories.json';
import centersData from './data/centers.json';
import contractsData from './data/contracts.json';
import couponsData from './data/coupons.json';
import favoritesData from './data/favorites.json';
import footprintsData from './data/footprints.json';
import homeData from './data/home.json';
import housesData from './data/houses.json';
import notificationsData from './data/notifications.json';
import ordersData from './data/orders.json';
import reviewsData from './data/reviews.json';
import servicesData from './data/services.json';
import userData from './data/user.json';
import { mockEmailChange } from './email-change';
import { mockPhoneChange } from './phone-change';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const categories = clone(categoriesData) as unknown as Category[];
const centers = clone(centersData) as unknown as ServiceCenter[];
const cases = clone(casesData) as unknown as CaseStudy[];
const home = clone(homeData) as unknown as Pick<HomeData, 'hero' | 'floors'>;
const services = clone(servicesData) as unknown as Service[];
const coupons = clone(couponsData) as unknown as Coupon[];
const contracts = clone(contractsData) as unknown as Contract[];
const reviews = clone(reviewsData) as unknown as {
  id: string;
  author: string;
  rating: number;
  date: string;
  comment: LocalizedText;
  serviceId: string;
  tags?: string[];
  photos?: string[];
}[];

let user = clone(userData) as unknown as User;
let houses = clone(housesData) as unknown as House[];
let favoriteIds = clone(favoritesData) as unknown as string[];
let orders = clone(ordersData) as unknown as Order[];
let footprints = clone(footprintsData) as unknown as FootprintGroup[];
let notifications = clone(notificationsData) as unknown as AppNotification[];

const text = (en: string, ms: string, zh: string): LocalizedText => ({ en, ms, zh });
const nowIso = () => new Date().toISOString();
const parseBody = <T>(data: unknown): T => {
  if (typeof data === 'string') return JSON.parse(data) as T;
  return data as T;
};
const segmentsOf = (config: AxiosRequestConfig): string[] => {
  const url = (config.url ?? '').split('?')[0];
  return url.split('/').filter(Boolean);
};

const filterOrders = (filter: OrderFilter): Order[] => {
  const sorted = [...orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  switch (filter) {
    case 'todo':
      return sorted.filter((order) =>
        order.state === 'repair_pending' && order.status !== 'PROCESSING' && !order.technician,
      );
    case 'confirmation':
      return sorted.filter((order) =>
        orderAwaitsAdditionConfirmation(order) ||
        (!waitingForDrawings(order) && ['plan_confirm', 'design_confirm', 'material_confirm', 'repair_quote'].includes(order.state)),
      );
    case 'pay':
      return sorted.filter((order) => order.state === 'pay_first');
    case 'service':
      return sorted.filter((order) => !orderAwaitsAdditionConfirmation(order) && (
        waitingForDrawings(order) ||
        (order.state === 'repair_pending' && (order.status === 'PROCESSING' || Boolean(order.technician))) ||
        [
          'construction',
          'repairing',
          'repair_dispatched',
          'acceptance',
          'repair_acceptance',
          'rectification',
        ].includes(order.state)),
      );
    case 'completed':
      return sorted.filter((order) => order.state === 'completed');
    case 'cancelled':
      return sorted.filter((order) => ['cancelled', 'refund_pending'].includes(order.state));
    case 'after_sale':
      return sorted.filter((order) => order.state === 'after_sale');
    default:
      return sorted;
  }
};

const buildHome = (): HomeData => {
  const activeOrder = orders.find(
    (order) => !['completed', 'after_sale', 'refund_pending'].includes(order.state),
  );
  return {
    hero: home.hero,
    categories,
    primaryCategories: categories.slice(0, 5),
    shortcuts: services.slice(0, 15),
    sections: [
      {
        key: 'WINTER',
        style: 'feature',
        services: services.slice(0, 4),
      },
      {
        key: 'DOORS',
        style: 'feature',
        services: services.slice(4, 7),
      },
    ],
    products: services.filter((service) => service.popular).slice(0, 6),
    coupons: coupons.filter((coupon) => coupon.status === 'unused').slice(0, 4),
    floors: home.floors,
    cases,
    center: centers.find((center) => center.id === user.centerId) ?? centers[0],
    activeOrder: activeOrder
      ? {
          id: activeOrder.id,
          serviceName: activeOrder.serviceName,
          state: activeOrder.state,
          amount: activeOrder.amount,
          icon: activeOrder.cover,
          scheduledAt: activeOrder.scheduledAt,
        }
      : null,
  };
};

const buildProfile = (): User => ({
  ...user,
  addressesCount: houses.length,
  couponsCount: coupons.filter((coupon) => coupon.status === 'unused').length,
  favoritesCount: favoriteIds.length,
});

const findOrder = (id: string) => orders.find((order) => order.id === id);
const findService = (id: string) => services.find((service) => service.id === id);

const addLog = (order: Order, en: string, ms: string, zh: string) => {
  order.logs.unshift({
    id: `log-${Date.now()}`,
    time: nowIso(),
    text: text(en, ms, zh),
    type: 'info',
  });
};

const makeSession = (input?: { name?: string; phone?: string; email?: string }): AuthSession => {
  if (input?.phone) user = { ...user, phone: input.phone };
  if (input?.email) user = { ...user, email: input.email };
  if (input?.name) user = { ...user, name: input.name };
  return {
    accessToken: `mock-jwt-${Date.now()}`,
    refreshToken: `mock-refresh-${Date.now()}`,
    user: buildProfile(),
  };
};

export function setupMocks(api: AxiosInstance) {
  const mock = new MockAdapter(api, {
    delayResponse: 320,
    onNoMatch: 'throwException',
  });
  mockPhoneChange(mock, (phone) => { user = { ...user, phone }; });
  mockEmailChange(mock, () => user.email, (email) => { user = { ...user, email }; });
  mock.onPost('/auth/account-recovery').reply(({ data }) => {
    const { email } = parseBody<{ email: string }>(data);
    return [201, { email: email.trim().toLowerCase() }];
  });

  // --- Auth --------------------------------------------------------------
  mock.onPost('/auth/otp/send').reply((config) => {
    const body = parseBody<{ phone?: string }>(config.data);
    if (!body.phone || body.phone.replace(/\D/g, '').length < 9) {
      return [400, { statusCode: 400, message: 'Enter a valid phone number.' }];
    }
    return [200, { success: true, expiresIn: 60, demoCode: MOCK_OTP_CODE }];
  });

  mock.onPost('/auth/login').reply((config) => {
    const body = parseBody<{
      mode: 'phone' | 'email';
      phone?: string;
      code?: string;
      email?: string;
      password?: string;
    }>(config.data);

    if (body.mode === 'phone') {
      if (!body.phone || body.phone.replace(/\D/g, '').length < 9) {
        return [400, { statusCode: 400, message: 'Enter a valid phone number.' }];
      }
      if (body.code !== MOCK_OTP_CODE) {
        return [400, { statusCode: 400, message: 'Invalid test verification code.' }];
      }
      return [200, makeSession({ phone: body.phone })];
    }

    if (!body.email?.includes('@')) {
      return [400, { statusCode: 400, message: 'Enter a valid email address.' }];
    }
    if (!body.password || body.password.length < 6) {
      return [400, { statusCode: 400, message: 'Password must be at least 6 characters.' }];
    }
    return [200, makeSession({ email: body.email })];
  });

  mock.onPost('/auth/register').reply((config) => {
    const body = parseBody<{ name?: string; phone?: string; code?: string; password?: string }>(
      config.data,
    );
    if (body.code !== MOCK_OTP_CODE) {
      return [400, { statusCode: 400, message: 'Invalid test verification code.' }];
    }
    if (!body.password || body.password.length < 8) {
      return [400, { statusCode: 400, message: 'Password must be at least 8 characters.' }];
    }
    return [201, makeSession({ name: body.name, phone: body.phone })];
  });

  mock.onGet('/auth/profile').reply(() => [200, buildProfile()]);
  mock.onGet('/profile').reply(() => [200, buildProfile()]);
  mock.onPatch('/profile').reply((config) => {
    const body = parseBody<Partial<User>>(config.data);
    user = { ...user, ...body };
    return [200, buildProfile()];
  });

  // --- Catalog -----------------------------------------------------------
  mock.onGet('/home').reply(() => [200, buildHome()]);
  mock.onGet('/categories').reply(() => [200, categories]);
  mock.onGet('/centers').reply(() => [200, centers]);
  mock.onGet(/\/centers\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const center = centers.find((item) => item.id === id);
    return center ? [200, center] : [404, { message: 'Center not found.' }];
  });

  mock.onGet(/\/services\/[^/]+\/reviews$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const matched = reviews.filter((review) => review.serviceId === id);
    return [200, matched];
  });

  mock.onGet(/\/services\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const service = findService(id);
    if (!service) return [404, { message: 'Service not found.' }];
    if (!footprints[0].items.some((item) => item.serviceId === id)) {
      footprints[0].items.unshift({
        serviceId: service.id,
        name: service.name,
        price: service.price,
        icon: service.icon,
        visitedAt: nowIso(),
      });
    }
    return [200, service];
  });

  mock.onGet('/services').reply((config) => {
    const categoryId = (config.params as { categoryId?: string } | undefined)?.categoryId;
    const query = ((config.params as { q?: string } | undefined)?.q ?? '').trim().toLowerCase();
    const filtered = services.filter((service) => {
      if (categoryId && service.categoryId !== categoryId) return false;
      if (!query) return true;
      return [service.name.en, service.name.ms, service.name.zh]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    return [200, { items: filtered, total: filtered.length } satisfies PageResult<Service>];
  });

  mock.onGet(/\/cases\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const item = cases.find((entry) => entry.id === id);
    return item ? [200, item] : [404, { message: 'Case not found.' }];
  });

  mock.onGet('/cases').reply(() => [200, cases]);

  // --- Orders ------------------------------------------------------------
  mock.onGet('/orders').reply((config) => {
    const filter = ((config.params as { filter?: OrderFilter } | undefined)?.filter ??
      'all') as OrderFilter;
    const filtered = filterOrders(filter);
    return [200, { items: filtered, total: filtered.length } satisfies PageResult<Order>];
  });

  mock.onGet(/\/orders\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const order = findOrder(id);
    return order ? [200, order] : [404, { message: 'Order not found.' }];
  });

  mock.onPost('/orders').reply((config) => {
    const input = parseBody<CreateOrderInput>(config.data);
    const service = findService(input.serviceId);
    const house =
      houses.find((item) => item.id === input.houseId) ?? houses.find((item) => item.isDefault);
    if (!service) return [400, { message: 'Service not found.' }];
    if (!house) return [400, { message: 'Add a service address first.' }];
    const now = Date.now();
    const start = Date.parse(input.scheduledAt);
    if (!Number.isFinite(start) || (start <= now && start !== currentBookingStart(now))) {
      return [400, { code: 'booking_future_appointment_required' }];
    }
    if (input.urgent && toIsoDate(new Date(start)) !== toIsoDate(new Date(now))) {
      return [400, { code: 'booking_urgent_today_only' }];
    }

    const center = centers.find((item) => item.id === service.centerId) ?? centers[0];
    const coupon = coupons.find((item) => item.id === input.couponId && item.status === 'unused');
    const urgentFee = input.urgent ? (service.urgentCalloutFee ?? 50) : 0;
    const subtotal = service.price + urgentFee;
    const discount = coupon && subtotal >= coupon.minSpend ? coupon.value : 0;
    const amount = Math.max(0, subtotal - discount);
    const type: Order['type'] =
      service.categoryId === 'renovation' || service.categoryId === 'center'
        ? 'renovation'
        : 'repair';
    const state: Order['state'] = service.freeInspection
      ? 'repair_pending'
      : type === 'renovation'
        ? 'plan_confirm'
        : 'repair_pending';
    const createdAt = nowIso();
    const id = `HMF-${new Date().getFullYear()}-${1000 + orders.length + 1}`;

    const payments: Order['payments'] = [
      {
        id: `pay-${id}-1`,
        name:
          service.price === 0
            ? text('Inspection fee', 'Bayaran pemeriksaan', '检测费')
            : text('Service fee', 'Bayaran perkhidmatan', '服务费'),
        amount: Math.max(0, service.price - discount),
        status: service.price === 0 ? 'paid' : 'pending',
      },
    ];
    if (urgentFee > 0) {
      payments.push({
        id: `pay-${id}-2`,
        name: text('Urgent call-out', 'Kunjungan segera', '加急上门费'),
        amount: urgentFee,
        status: 'pending',
      });
    }

    const newOrder: Order = {
      id,
      type,
      serviceId: service.id,
      serviceName: service.name,
      state,
      centerId: center.id,
      centerName: center.name,
      amount,
      cover: service.icon,
      createdAt,
      scheduledAt: input.scheduledAt,
      address: [house.addressLine, house.postcode, house.city, house.state]
        .filter(Boolean)
        .join(', '),
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      notes: input.notes,
      photos: input.photos ?? [],
      payments,
      additions: [],
      designConfirmed: false,
      materialConfirmed: false,
      technician:
        type === 'repair'
          ? {
              id: 'tech-kumar',
              name: 'Kumar',
              phone: '+60136667777',
              rating: 4.8,
              jobs: 194,
              skills: [
                text('Plumbing', 'Paip', '管道'),
                text('Leak detection', 'Kesan kebocoran', '漏水检测'),
              ],
            }
          : undefined,
      logs: [
        {
          id: `log-${id}-1`,
          time: createdAt,
          text: text(
            'Booking received. Our service center will contact you to confirm.',
            'Tempahan diterima. Pusat perkhidmatan kami akan menghubungi anda untuk pengesahan.',
            '预约已收到，业务中心会联系你确认。',
          ),
          type: 'info',
        },
      ],
      photoWall: {
        user: input.photos ?? [],
        before: [],
        during: [],
        after: [],
      },
    };

    orders.unshift(newOrder);
    if (coupon) coupon.status = 'used';
    return [201, newOrder];
  });

  mock.onPost(/\/orders\/[^/]+\/actions$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const order = findOrder(id);
    if (!order) return [404, { message: 'Order not found.' }];
    const body = parseBody<{ action: string; payload?: Record<string, unknown> }>(config.data);

    if (order.state === 'after_sale' &&
        !['schedule_after_sale', 'resolve_after_sale', 'cancel_after_sale'].includes(body.action)) {
      return [400, { message: 'An after-sales request is in progress.' }];
    }

    switch (body.action) {
      case 'cancel': {
        const paid = order.payments
          .filter((entry) => entry.status === 'paid')
          .reduce((sum, entry) => sum + entry.amount, 0);
        const amount = body.payload?.refundAmount ?? 0;
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > paid) {
          return [400, { message: 'Refund amount must be between zero and the amount paid.' }];
        }
        order.status = 'CANCELLED';
        order.state = paid > 0 ? 'refund_pending' : 'cancelled';
        if (paid > 0) order.refundRequest = { status: 'pending', amount };
        break;
      }
      case 'confirm_design': {
        order.designConfirmed = true;
        order.state = 'pay_first';
        addLog(
          order,
          'Design approved. First payment is now available.',
          'Reka bentuk diluluskan. Bayaran pertama kini tersedia.',
          '设计图已确认，现在可以支付首付款。',
        );
        break;
      }
      case 'pay': {
        const isAcceptance = ['acceptance', 'repair_acceptance'].includes(order.state);
        if (isAcceptance && !order.acceptedAt)
          return [400, { message: 'Confirm acceptance before paying the balance.' }];
        order.payments = order.payments.map((payment) =>
          payment.status === 'pending' ? { ...payment, status: 'paid' as const } : payment,
        );
        order.state = isAcceptance
          ? 'completed'
          : order.type === 'renovation'
            ? 'construction'
            : 'repairing';
        addLog(
          order,
          'Payment received. The team has been notified.',
          'Bayaran diterima. Pasukan telah dimaklumkan.',
          '付款已收到，团队已收到通知。',
        );
        break;
      }
      case 'approve_quote': {
        if (order.repairQuote) {
          const payable = Math.max(0, order.repairQuote.total - order.repairQuote.visitFee);
          order.amount = payable;
          order.payments = [
            {
              id: `pay-${order.id}-visit`,
              name: text('Call-out fee', 'Bayaran kunjungan', '上门费'),
              amount: 0,
              status: 'paid',
            },
            {
              id: `pay-${order.id}-repair`,
              name: text('Repair fee', 'Bayaran pembaikan', '维修费'),
              amount: payable,
              status: payable > 0 ? 'pending' : 'paid',
            },
          ];
        }
        order.state = order.payments.some(
          (payment) => payment.status === 'pending' && payment.amount > 0,
        )
          ? 'pay_first'
          : 'repairing';
        addLog(order, 'Quote approved.', 'Sebut harga diluluskan.', '报价已确认。');
        break;
      }
      case 'decline_repair': {
        const visitFee = order.repairQuote?.visitFee ?? 0;
        order.amount = visitFee;
        order.payments = [
          {
            id: `pay-${order.id}-visit`,
            name: text('Call-out fee', 'Bayaran kunjungan', '上门费'),
            amount: visitFee,
            status: 'paid',
          },
        ];
        order.state = 'completed';
        addLog(
          order,
          'Repair declined. Only the call-out fee was charged.',
          'Pembaikan ditolak. Hanya bayaran kunjungan dikenakan.',
          '已放弃维修，仅收取上门费。',
        );
        break;
      }
      case 'confirm_material': {
        order.materialConfirmed = true;
        order.state = 'construction';
        addLog(
          order,
          'Materials confirmed. Construction can proceed.',
          'Bahan disahkan. Pembinaan boleh diteruskan.',
          '材料已确认，可以开始施工。',
        );
        break;
      }
      case 'approve_addition': {
        const additionId = body.payload?.additionId as string | undefined;
        const addition = order.additions.find((item) => item.id === additionId);
        if (addition) {
          addition.status = 'approved';
          order.amount += addition.amount;
          order.payments.push({
            id: `pay-${order.id}-${addition.id}`,
            name: addition.name,
            amount: addition.amount,
            status: 'paid',
          });
          addLog(
            order,
            'Additional work approved and paid.',
            'Kerja tambahan diluluskan dan dibayar.',
            '增项已确认并付款。',
          );
        }
        break;
      }
      case 'reject_addition': {
        const additionId = body.payload?.additionId as string | undefined;
        const addition = order.additions.find((item) => item.id === additionId);
        if (addition) {
          addition.status = 'rejected';
          addLog(order, 'Additional work declined.', 'Kerja tambahan ditolak.', '增项已拒绝。');
        }
        break;
      }
      case 'reject_work': {
        const type = String(body.payload?.type ?? '');
        const reason = String(body.payload?.reason ?? '').trim();
        if (
          !['acceptance', 'repair_acceptance'].includes(order.state) ||
          order.acceptedAt ||
          !['unresolved', 'material', 'cleanup', 'damage', 'other'].includes(type) ||
          !reason
        ) {
          return [400, { message: 'Choose an issue and describe it.' }];
        }
        order.acceptanceRejections = [
          { type, reason, submittedAt: nowIso() },
          ...(order.acceptanceRejections ?? []),
        ];
        order.state = 'rectification';
        order.status = 'PROCESSING';
        break;
      }
      case 'accept_work': {
        const checked = body.payload?.checkedItems;
        if (
          !['acceptance', 'repair_acceptance'].includes(order.state) ||
          order.acceptedAt ||
          !(order.acceptanceItems ?? []).every(
            (item) => Array.isArray(checked) && checked.includes(item),
          )
        ) {
          return [400, { message: 'Confirm all acceptance items first.' }];
        }
        order.acceptedAt = nowIso();
        order.payments = order.payments.map((payment) =>
          payment.status === 'frozen' ? { ...payment, status: 'pending' as const } : payment,
        );
        if (!order.payments.some((payment) => payment.status === 'pending' && payment.amount > 0)) {
          order.state = 'completed';
        }
        const warranty = new Date();
        warranty.setFullYear(warranty.getFullYear() + 1);
        order.warrantyUntil = warranty.toISOString().slice(0, 10);
        addLog(
          order,
          'Work accepted. Final payment released.',
          'Kerja diterima. Bayaran akhir dilepaskan.',
          '已验收，尾款已释放。',
        );
        break;
      }
      case 'request_after_sale': {
        if (!canRequestOrderAfterSale(order)) {
          return [400, { code: 'warranty_expired', message: 'The warranty period has ended.' }];
        }
        const payload = (body.payload ?? {}) as Record<string, unknown>;
        const reason = String(payload.reason ?? '').trim();
        if (!reason) return [400, { message: 'Describe the issue.' }];
        order.state = 'after_sale';
        order.status = 'PROCESSING';
        order.afterSale = {
          ticketId: `mock-after-sale-${id}-${Date.now()}`,
          status: 'OPEN',
          type: String(payload.type ?? 'other'),
          reason,
          photos: Array.isArray(payload.photos)
            ? payload.photos.filter((item): item is string => typeof item === 'string')
            : [],
          requestedAt: nowIso(),
        };
        addLog(
          order,
          'After-sale request submitted. Support will contact you.',
          'Permohonan selepas jualan dihantar. Sokongan akan menghubungi anda.',
          '售后申请已提交，客服会联系你。',
        );
        break;
      }
      case 'schedule_after_sale': {
        const afterSale = order.afterSale;
        const appointmentAt = String(body.payload?.appointmentAt ?? '');
        if (order.state !== 'after_sale' || afterSale?.status !== 'PROCESSING' ||
            afterSale.decision !== 'REWORK' || afterSale.reworkStatus !== 'AWAITING_APPOINTMENT' ||
            afterSale.appointmentAt || !afterSale.ticketId || afterSale.ticketId !== body.payload?.ticketId) {
          return [400, { message: 'No rework visit to schedule.' }];
        }
        if (!validReworkTime(appointmentAt, order.warrantyUntil)) {
          return [400, { message: 'Choose a future appointment within the warranty period.' }];
        }
        order.afterSale = { ...afterSale, appointmentAt, reworkStatus: 'SCHEDULED' };
        addLog(order, 'Rework visit scheduled.', 'Lawatan pembaikan semula dijadualkan.', '已预约返工上门时间。');
        break;
      }
      case 'resolve_after_sale':
      case 'cancel_after_sale': {
        const afterSale = order.afterSale;
        if (order.state !== 'after_sale' || !afterSale ||
            !['OPEN', 'PROCESSING'].includes(afterSale.status) ||
            (body.payload?.ticketId && body.payload.ticketId !== afterSale.ticketId) ||
            (afterSale.decision === 'COMPENSATE' && afterSale.refundStatus !== 'FAILED')) {
          return [400, { message: 'No after-sales request to close.' }];
        }
        order.state = 'completed';
        order.status = 'COMPLETED';
        const resolved = body.action === 'resolve_after_sale';
        order.afterSale = {
          ...afterSale,
          ...(resolved ? { status: 'RESOLVED', resolvedAt: nowIso() } :
            { status: 'CANCELLED', cancelledAt: nowIso() }),
        };
        addLog(
          order,
          resolved ? 'After-sale issue resolved.' : 'After-sale request cancelled.',
          resolved ? 'Isu selepas jualan telah selesai.' : 'Permohonan selepas jualan dibatalkan.',
          resolved ? '售后问题已解决。' : '售后申请已撤回。',
        );
        break;
      }
      case 'reschedule': {
        const scheduledAt = body.payload?.scheduledAt as string | undefined;
        if (scheduledAt) order.scheduledAt = scheduledAt;
        addLog(order, 'Visit rescheduled.', 'Lawatan dijadualkan semula.', '上门时间已改期。');
        break;
      }
      default:
        return [400, { message: 'Unknown action.' }];
    }

    return [200, order];
  });

  mock.onPost(/\/orders\/[^/]+\/review$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const order = findOrder(id);
    if (!order) return [404, { message: 'Order not found.' }];
    const body = parseBody<NonNullable<Order['reviewBundle']>>(config.data);
    order.rating = body.service.rating;
    order.review = body.service.comment;
    order.reviewPhotos = body.photos;
    order.reviewBundle = body;
    const existing = reviews.findIndex((review) => review.id === order.id);
    if (existing >= 0) reviews.splice(existing, 1);
    reviews.unshift({
      id: order.id,
      author: body.anonymous ? '' : 'Customer',
      serviceId: order.serviceId,
      rating: body.service.rating,
      comment: text(body.service.comment, body.service.comment, body.service.comment),
      tags: body.service.tags,
      photos: body.photos,
      date: nowIso(),
    });
    addLog(order, 'Thanks for your review.', 'Terima kasih atas ulasan anda.', '感谢你的评价。');
    return [200, order];
  });

  // --- Contracts ---------------------------------------------------------
  mock
    .onGet('/contracts')
    .reply(() => [
      200,
      { items: contracts, total: contracts.length } satisfies PageResult<Contract>,
    ]);
  mock.onGet(/\/contracts\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const contract = contracts.find((item) => item.id === id);
    return contract ? [200, contract] : [404, { message: 'Contract not found.' }];
  });

  // --- Houses ------------------------------------------------------------
  mock
    .onGet('/houses')
    .reply(() => [200, { items: houses, total: houses.length } satisfies PageResult<House>]);

  mock.onGet('/houses/suggestions').reply((config) => {
    const { city, keywords } = (config.params ?? {}) as { city?: string; keywords?: string };
    const suggestions = [
      { name: '深圳市民中心', address: '福中三路', district: '广东省深圳市福田区', latitude: 22.546, longitude: 114.056 },
      { name: '益田花园', address: '益田南路1006号', district: '广东省深圳市福田区', latitude: 22.515, longitude: 114.056 },
    ];
    return [200, city === '深圳市' && keywords
      ? suggestions.filter((suggestion) => suggestion.name.includes(keywords))
      : []];
  });

  mock.onPost('/houses').reply((config) => {
    const body = parseBody<Omit<House, 'id'>>(config.data);
    if (body.isDefault) houses = houses.map((house) => ({ ...house, isDefault: false }));
    const house: House = { ...body, id: `house-${Date.now()}` };
    houses.unshift(house);
    return [201, house];
  });

  mock.onPatch(/\/houses\/[^/]+\/default$/).reply((config) => {
    const id = segmentsOf(config)[1];
    houses = houses.map((house) => ({ ...house, isDefault: house.id === id }));
    return [200, houses];
  });

  mock.onPatch(/\/houses\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const body = parseBody<Partial<House>>(config.data);
    if (body.isDefault) houses = houses.map((house) => ({ ...house, isDefault: false }));
    houses = houses.map((house) => (house.id === id ? { ...house, ...body, id } : house));
    return [200, houses.find((house) => house.id === id)];
  });

  mock.onDelete(/\/houses\/[^/]+$/).reply((config) => {
    const id = segmentsOf(config)[1];
    houses = houses.filter((house) => house.id !== id);
    if (houses.length && !houses.some((house) => house.isDefault)) houses[0].isDefault = true;
    return [200, { success: true }];
  });

  // --- Favorites, footprints, coupons ------------------------------------
  mock.onGet('/favorites').reply(() => {
    const items = favoriteIds
      .map((id) => findService(id))
      .filter((service): service is Service => Boolean(service));
    return [200, { items, total: items.length } satisfies PageResult<Service>];
  });

  mock.onPost(/\/favorites\/[^/]+\/toggle$/).reply((config) => {
    const id = segmentsOf(config)[1];
    const exists = favoriteIds.includes(id);
    favoriteIds = exists ? favoriteIds.filter((item) => item !== id) : [id, ...favoriteIds];
    return [200, { favorited: !exists }];
  });

  mock.onGet('/footprints').reply(() => [200, footprints]);
  mock.onGet('/coupons').reply((config) => {
    const status = (config.params as { status?: Coupon['status'] } | undefined)?.status;
    const items = status ? coupons.filter((coupon) => coupon.status === status) : coupons;
    return [200, { items, total: items.length } satisfies PageResult<Coupon>];
  });

  // --- Notifications -----------------------------------------------------
  mock
    .onGet('/notifications')
    .reply(() => [
      200,
      { items: notifications, total: notifications.length } satisfies PageResult<AppNotification>,
    ]);
  mock
    .onGet('/notifications/unread-count')
    .reply(() => [200, { count: notifications.filter((item) => !item.read).length }]);
  mock.onPost('/notifications/read-all').reply(() => {
    notifications = notifications.map((item) => ({ ...item, read: true }));
    return [200, { success: true }];
  });
  mock.onPost(/\/notifications\/[^/]+\/read$/).reply((config) => {
    const id = segmentsOf(config)[1];
    notifications = notifications.map((item) => (item.id === id ? { ...item, read: true } : item));
    return [200, { success: true }];
  });

  return mock;
}
