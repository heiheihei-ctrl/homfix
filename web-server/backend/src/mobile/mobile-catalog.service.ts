import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { CatalogCache } from './catalog-cache';
import { LEGACY_CATEGORY_ID } from '../common/utils/app-categories';
import { readServiceWorkflow } from '../services/service-workflow';
import { Order, ServiceItem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { mobileOrderState } from './mobile-order-state';
import { serviceCenterConfigured } from './mobile-service-coverage';
import { resolveWarranty } from './mobile-warranty';
import {
  Document,
  couponTitle,
  document,
  page,
  records,
  strings,
  text,
  validNow,
  validityEnd,
  validityStart,
} from './mobile.utils';

export interface OrderServiceIcon {
  code: string;
  categoryId?: string;
  imageUrl?: string;
}

/** 旧数据 mobileData.categoryId=center 的服务，归入现有的图片分类 */
const CENTER_BY_CODE: Record<string, string> = {
  'svc-smart-lock': 'locksmith',
  'svc-water-purifier': 'installation',
  'svc-custom-cabinet': 'renovation',
  'svc-solar-panel': 'installation',
};

/** 评价列表隐藏客户姓名，仅保留首字 */
function maskName(value: string): string {
  const name = String(value ?? '').trim();
  if (!name) return 'Customer';
  return `${[...name][0]}***`;
}

/** 后台维护的多语言文案；缺失时回退到服务名称 */
function localizedOr(value: unknown, fallback: string): unknown {
  if (typeof value === 'string' && value.trim()) return text(value);
  const details = document(value);
  const filled = ['zh', 'zh-CN', 'zh-TW', 'en', 'ms'].some(
    (key) => typeof details[key] === 'string' && String(details[key]).trim(),
  );
  return filled ? value : text(fallback);
}

/** 取多语言文案的纯文本，用于回退 */
function localizedPlain(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  const details = document(value);
  return String(
    details.zh ?? details['zh-CN'] ?? details.en ?? details.ms ?? '',
  ).trim();
}

@Injectable()
export class MobileCatalogService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly cache?: CatalogCache) {}

  async content(key: string) {
    const load = async () => (await this.prisma.mobileContent.findUnique({ where: { key } }))?.value;
    return this.cache && ['categories', 'home_banner', 'cases'].includes(key)
      ? this.cache.read(key, load) : load();
  }

  async centers() {
    const rows = await this.prisma.businessCenter.findMany({
      where: { status: 'OPEN' },
    });
    return rows.map((center) => ({
      id: String(center.id),
      name: text(center.name),
      address: text(center.serviceArea),
      phone: process.env.SUPPORT_PHONE ?? '+60388889999',
      distanceKm: 0,
      latitude: center.latitude,
      longitude: center.longitude,
      city: center.city,
    }));
  }

  serviceView(
    item: ServiceItem,
    centerId: string,
    extras: {
      rating?: number;
      reviewsCount?: number;
      warrantyDays?: number;
    } = {},
  ): Document {
    const details = document(item.mobileData);
    // 服务项目直接引用后台「分类管理」的分类标识；旧数据按历史枚举兜底
    const fallbackCategoryId = item.code.startsWith('RN-')
      ? 'renovation'
      : (LEGACY_CATEGORY_ID[item.category] ?? 'repair');
    const curatedCategoryId =
      typeof details.categoryId === 'string' ? details.categoryId : '';
    // center 分类已从后台移除，落到最接近的图片分类
    const configuredCategoryId =
      item.categoryId ||
      (curatedCategoryId === 'center'
        ? (CENTER_BY_CODE[item.code] ?? fallbackCategoryId)
        : curatedCategoryId || fallbackCategoryId);
    // 局改按后台业务类型分组，未设置类型的旧服务仍沿用原分类。
    const categoryId = details.businessType === 'RENOVATION'
      ? 'renovation'
      : details.businessType === 'REPAIR' && configuredCategoryId === 'renovation'
        ? 'house-repair'
        : configuredCategoryId;
    const summaryText = localizedPlain(details.summary) || item.name;
    const descriptionText = localizedPlain(details.description) || summaryText;
    const translations = document(details.localizedContent);
    const translationsFor = (field: string) => Object.fromEntries(
      Object.entries(document(translations[field])).filter(([, value]) =>
        typeof value === 'string' && value.trim()),
    );
    const translatedList = (field: string) => {
      const base = strings(details[field]);
      const versions = Object.entries(document(translations[field]))
        .map(([locale, value]) => ({ locale, lines: strings(value) }));
      const count = Math.max(base.length, ...versions.map(({ lines }) => lines.length));
      return Array.from({ length: count }, (_, index) => ({
        ...text(base[index] ?? ''),
        ...Object.fromEntries(versions.flatMap(({ locale, lines }) =>
          lines[index] ? [[locale, lines[index]]] : [])),
      }));
    };
    const { inspectionItems: _inspectionItems, quoteRecommendations: _quoteRecommendations,
      ...publicDetails } = details;
    const { possibleProblems, urgentCalloutFee } = readServiceWorkflow(details);
    return {
      ...publicDetails,
      possibleProblems,
      urgentCalloutFee,
      summary: { ...document(localizedOr(details.summary, summaryText)), ...translationsFor('summary') },
      description: { ...document(localizedOr(details.description, descriptionText)), ...translationsFor('description') },
      homeBadgeText: { ...text(String(details.homeBadge ?? '')), ...translationsFor('homeBadge') },
      homeShortcutBadgeText: { ...text(String(details.homeShortcutBadge ?? '')), ...translationsFor('homeShortcutBadge') },
      warrantyText: { ...text(String(details.warranty ?? '')), ...translationsFor('warranty') },
      bookingStepTexts: translatedList('bookingSteps'),
      unit: text('per visit'),
      icon: 'wrench',
      color: '#EFF8F2',
      // 后台「服务保障标签」：转成多语言结构，App 直接按当前语言渲染
      features: translatedList('features'),
      images: strings(details.images),
      detailImages: strings(details.detailImages),
      categoryId,
      id: String(item.id),
      code: item.code,
      price: Number(item.basePrice),
      durationMinutes: item.durationMin,
      centerId,
      rating: extras.rating ?? 0,
      reviewsCount: extras.reviewsCount ?? 0,
      warrantyDays: extras.warrantyDays ?? Number(details.warrantyDays ?? 30),
      name: { ...document(details.name), ...translationsFor('name'), zh: item.name, 'zh-CN': item.name },
    };
  }

  /** 后台「系统管理 → 交易设置」等全局配置（第一条记录） */
  async settings(): Promise<Document> {
    const rows = await this.prisma.managementRecord.findMany({
      where: { module: 'settings' },
      orderBy: { createdAt: 'asc' },
      take: 1,
    });
    return rows.length ? document(rows[0].data) : {};
  }

  /** 通用规则表读取，如 pricing-rules / warranty-rules */
  async rules(module: string): Promise<Document[]> {
    const rows = await this.prisma.managementRecord.findMany({
      where: { module },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({ id: row.id, ...document(row.data) }));
  }

  async warranty(serviceId: string, legacyCategory: string) {
    const id = Number(serviceId);
    const [rules, settings, service] = await Promise.all([
      this.rules('warranty-rules'),
      this.settings(),
      Number.isSafeInteger(id) && id > 0
        ? this.prisma.serviceItem.findUnique({
            where: { id },
            select: { categoryId: true },
          })
        : null,
    ]);
    return resolveWarranty(rules, settings.defaultWarrantyDays, {
      id: serviceId,
      category: service?.categoryId ?? undefined,
      legacyCategory,
    });
  }

  /** 各服务已完成订单的真实评分汇总 */
  private async ratingStats() {
    const rows = await this.prisma.order.findMany({
      where: { status: 'COMPLETED' },
      select: { mobileData: true },
    });
    const stats = new Map<string, { total: number; count: number }>();
    for (const row of rows) {
      const details = document(row.mobileData);
      const serviceId = String(details.serviceId ?? '');
      const rating = Number(details.rating);
      if (!serviceId || !Number.isFinite(rating) || rating <= 0) continue;
      const current = stats.get(serviceId) ?? { total: 0, count: 0 };
      current.total += rating;
      current.count += 1;
      stats.set(serviceId, current);
    }
    return stats;
  }

  async services(query: Document = {}) {
    const results = this.cache
      ? await this.cache.read('services', () => this.liveServices())
      : await this.liveServices();
    return page(results.filter(item =>
      (!query.categoryId || item.categoryId === query.categoryId) &&
      (!query.q || JSON.stringify(item.name).toLowerCase().includes(String(query.q).toLowerCase())),
    ));
  }

  private async liveServices() {
    const [items, centers, warrantyRules, settings, ratingStats] =
      await Promise.all([
        this.prisma.serviceItem.findMany({
          where: { enabled: true },
          orderBy: { id: 'asc' },
        }),
        this.centers(),
        this.rules('warranty-rules'),
        this.settings(),
        this.ratingStats(),
      ]);
    const results = items
      .filter((item) =>
        centers.some((center) => serviceCenterConfigured(item.cities, center.city)),
      )
      .map((item) => {
        const stats = ratingStats.get(String(item.id));
        return this.serviceView(
          item,
          String(
            centers.find((center) => serviceCenterConfigured(item.cities, center.city))?.id ??
              '',
          ),
          {
            rating: stats
              ? Math.round((stats.total / stats.count) * 10) / 10
              : 0,
            reviewsCount: stats?.count ?? 0,
            warrantyDays: resolveWarranty(warrantyRules, settings.defaultWarrantyDays, {
              id: String(item.id),
              category: item.categoryId ?? undefined,
              legacyCategory: item.category,
            }).days,
          },
        );
      })
      .filter(
        (item) =>
          item.categoryId !== 'cleaning' &&
          !['CLEANING', 'INSTALLATION', 'DESIGN'].includes(String(item.businessType)) &&
          !(/全屋(?:翻新|改造|装修)/.test(localizedPlain(item.name))),
      );
    return results;
  }

  async service(id: string) {
    const items = await this.liveServices();
    const item = items.find((entry) => entry.id === id);
    if (!item) throw new NotFoundException('Service not found.');
    return item;
  }

  /** 服务评价：读取真实已完成订单中的评分与文字评价 */
  async reviews(serviceId: string) {
    await this.service(serviceId);
    const rows = await this.prisma.order.findMany({
      where: {
        status: 'COMPLETED',
        mobileData: { path: ['rating'], gte: 1 },
        OR: [
          { mobileData: { path: ['serviceId'], equals: serviceId } },
          { mobileData: { path: ['serviceId'], equals: Number(serviceId) } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
    });
    return rows
      .map((row) => ({ row, details: document(row.mobileData) }))
      .filter(
        ({ details }) =>
          String(details.serviceId ?? '') === serviceId &&
          typeof details.rating === 'number' &&
          Number(details.rating) > 0,
      )
      .map(({ row, details }) => ({
        id: row.orderNo,
        author: document(details.reviewBundle).anonymous === true ? '' : maskName(row.customerName),
        rating: Number(details.rating),
        date: typeof details.reviewedAt === 'string' ? details.reviewedAt : row.updatedAt.toISOString(),
        comment: text(String(details.review ?? '')),
        tags: strings(document(document(details.reviewBundle).service).tags),
        photos: strings(details.reviewPhotos),
        serviceId,
      }));
  }

  /**
   * AI 问价：以服务基础价为基准，叠加后台「附加费规则」中命中的项目。
   * 规则字段：kind=URGENT/CITY/SPEC/BRAND/NIGHT，key=匹配值，amount=金额，status=ACTIVE。
   */
  async quote(input: Document) {
    const service = await this.service(String(input.serviceId ?? ''));
    const [rules, settings] = await Promise.all([
      this.rules('pricing-rules'),
      this.settings(),
    ]);
    const active = rules.filter(
      (rule) => String(rule.status ?? 'ACTIVE') !== 'PAUSED',
    );
    const amountOf = (kind: string, fallback: number) => {
      const match = active.find((rule) => String(rule.kind) === kind);
      const amount = Number(match?.amount ?? fallback);
      return Number.isFinite(amount) && amount > 0 ? amount : fallback;
    };

    const items: Array<{ label: ReturnType<typeof text>; amount: number }> = [
      { label: text('Service fee'), amount: Number(service.price) },
    ];
    const urgent = input.urgent === true;
    if (urgent)
      items.push({
        label: text('Urgent service'),
        amount: readServiceWorkflow(service).urgentCalloutFee,
      });

    const city = String(input.city ?? '')
      .trim()
      .toLowerCase();
    if (city) {
      const rule = active.find(
        (entry) =>
          String(entry.kind) === 'CITY' &&
          String(entry.key).toLowerCase() === city,
      );
      if (rule) {
        items.push({
          label: text(`Service area · ${String(rule.key)}`),
          amount: Number(rule.amount),
        });
      }
    }

    for (const [field, kind] of [
      ['spec', 'SPEC'],
      ['brand', 'BRAND'],
      ['timeSlot', 'NIGHT'],
    ] as const) {
      const value = String(input[field] ?? '')
        .trim()
        .toLowerCase();
      if (!value) continue;
      const rule = active.find(
        (entry) =>
          String(entry.kind) === kind &&
          String(entry.key ?? '').toLowerCase() === value,
      );
      if (rule) {
        items.push({
          label: text(`${String(rule.name ?? kind)} · ${String(rule.key)}`),
          amount: Number(rule.amount),
        });
      }
    }

    const total =
      Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
    const spread = Math.max(20, Math.round(total * 0.1 * 100) / 100);
    return {
      serviceId: service.id,
      serviceName: service.name,
      basePrice: Number(service.price),
      items,
      min: Math.max(0, Math.round((total - spread) * 100) / 100),
      max: Math.round((total + spread) * 100) / 100,
      total,
      currency: 'RM',
      note: text(
        String(
          settings.quoteNote ??
            'Reference price only. Final price is confirmed after on-site inspection.',
        ),
      ),
    };
  }

  /**
   * 后台「营销中心 → 优惠券」中状态为 ACTIVE（发放中）且处于有效期内的记录，
   * 映射成 App 首页「早鸟福利」卡片所需的结构。
   * @param claimedIds 当前用户已领取过的优惠券 id，用于在 App 上标记「已领取」
   */
  async activeCoupons(claimedIds: Set<string> = new Set()) {
    const rows = await this.prisma.managementRecord.findMany({
      where: { module: 'coupons' },
      orderBy: { createdAt: 'desc' },
    });
    return rows
      .map((row) => ({ id: row.id, data: document(row.data) }))
      .filter(({ data }) => data.status === 'ACTIVE' && validNow(data.validity))
      .sort((a, b) => Number(a.data.value ?? 0) - Number(b.data.value ?? 0))
      .map(({ id, data }) => {
        const value = Number(data.value ?? 0);
        const minSpend = Number(data.minSpend ?? 0);
        return {
          id,
          code: id,
          title: couponTitle(minSpend, value, data),
          value,
          minSpend,
          validFrom: validityStart(data.validity),
          expiresAt: validityEnd(data.validity),
          status: 'unused',
          claimed: claimedIds.has(id),
        };
      });
  }

  /** 分类列表：过滤掉后台停用的分类，并按「排序权重」升序；homeOnly 时只保留首页展示的分类 */
  async categories(homeOnly = false): Promise<unknown[]> {
    const raw = await this.content('categories');
    const list = Array.isArray(raw) ? raw : [];
    return list
      .filter((item) => {
        const row = document(item);
        if (row.enabled === false || row.id === 'cleaning' || row.parentId === 'cleaning') {
          return false;
        }
        return homeOnly ? row.visible !== false : true;
      })
      .map((item) => {
        const row = document(item);
        return row.id === 'renovation' ? {
          ...row,
          name: { zh: '局部改造', en: 'Partial renovation', ms: 'Ubah Suai Separa' },
        } : item;
      })
      .sort(
        (a, b) => Number(document(a).sort ?? 0) - Number(document(b).sort ?? 0),
      );
  }

  async orderServiceIcons(orders: Pick<Order, 'id' | 'category' | 'serviceName' | 'mobileData'>[]) {
    const serviceId = (order: (typeof orders)[number]) => {
      const id = Number(document(order.mobileData).serviceId);
      return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : undefined;
    };
    const ids = [...new Set(orders.flatMap((order) => serviceId(order) ?? []))];
    const names = [...new Set(orders.filter((order) => !serviceId(order)).map((order) => order.serviceName))];
    if (!ids.length && !names.length) return new Map<number, OrderServiceIcon>();
    const services = await this.prisma.serviceItem.findMany({
      where: { OR: [{ id: { in: ids } }, { name: { in: names } }] },
      select: { id: true, name: true, category: true, categoryId: true, code: true, mobileData: true },
    });
    const byId = new Map(services.map((service) => [service.id, service]));
    const byName = new Map<string, (typeof services)[number] | null>();
    for (const service of services) {
      const key = JSON.stringify([service.category, service.name]);
      byName.set(key, byName.has(key) ? null : service);
    }
    const icons = new Map<number, OrderServiceIcon>();
    for (const order of orders) {
      const id = serviceId(order);
      const item = id ? byId.get(id) : byName.get(JSON.stringify([order.category, order.serviceName]));
      if (!item) continue;
      const imageUrl = document(item.mobileData).homeShortcutIcon;
      icons.set(order.id, {
        code: item.code,
        categoryId: item.categoryId ?? LEGACY_CATEGORY_ID[item.category],
        imageUrl: typeof imageUrl === 'string' ? imageUrl : undefined,
      });
    }
    return icons;
  }

  async home(accountId: string) {
    const [services, centers, categories, banner, account, order] =
      await Promise.all([
        this.services(),
        this.centers(),
        this.categories(true),
        this.content('home_banner'),
        this.prisma.mobileAccount.findUniqueOrThrow({
          where: { id: accountId },
        }),
        this.prisma.order.findFirst({
          where: {
            customerId: accountId,
            status: { in: ['PENDING', 'PROCESSING'] },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
    const claimedIds = new Set(
      records(document(account.state).coupons).map((item) =>
        String(item.id ?? ''),
      ),
    );
    const coupons = await this.activeCoupons(claimedIds);
    const first = services.items[0];
    // 金刚区：后台标记为「首页金刚区大图标」的一级分类优先，最多 5 个
    const allCategories = (categories ?? []) as Array<Record<string, unknown>>;
    const rootCategories = allCategories.filter((item) => !item.parentId);
    const primaryCategories = rootCategories
      .filter((item) => item.primary === true)
      .slice(0, 5);
    if (primaryCategories.length < 5) {
      for (const item of rootCategories) {
        if (primaryCategories.length >= 5) break;
        if (!primaryCategories.includes(item)) primaryCategories.push(item);
      }
    }
    // 小图标快捷入口来自服务管理的「首页快捷入口」，按「首页排序」升序；未配置排序的排在后面
    const serviceItems = services.items as Array<Record<string, unknown>>;
    const sortOf = (item: Record<string, unknown>) => {
      const value = Number(item.homeSort);
      return Number.isFinite(value) && value > 0
        ? value
        : Number.MAX_SAFE_INTEGER;
    };
    const shortcutServices = serviceItems
      .filter((item) => item.homeShortcut === true)
      .sort((a, b) => sortOf(a) - sortOf(b) || Number(a.id) - Number(b.id));
    const shortcuts =
      shortcutServices.length > 0
        ? shortcutServices
        : serviceItems.slice(0, 15);
    // 首页板块：服务的「展示板块」决定归入哪个板块，feature 为双列图文卡，product 为商品卡
    const FEATURE_SECTIONS = new Set(['WINTER', 'DOORS']);
    const SECTION_ORDER = ['WINTER', 'DOORS', 'HOT', 'NEW', 'DEAL'];
    const configuredKeys = [
      ...new Set(
        serviceItems
          .map((item) => String(item.homeSection ?? '').trim())
          .filter((key) => key.length > 0),
      ),
    ];
    const sectionKeys = [
      ...SECTION_ORDER.filter((key) => configuredKeys.includes(key)),
      ...configuredKeys.filter((key) => !SECTION_ORDER.includes(key)),
    ];
    const sections = sectionKeys
      .map((key) => ({
        key,
        style: FEATURE_SECTIONS.has(key) ? 'feature' : 'product',
        services: serviceItems.filter(
          (item) => String(item.homeSection ?? '') === key,
        ),
      }))
      .filter((section) => section.services.length > 0);
    // 「更多热销服务推荐」：首页推荐且未归入上面板块的服务
    const sectioned = new Set(
      sections.flatMap((section) =>
        section.services.map((item) => String(item.id ?? '')),
      ),
    );
    const popularServices = serviceItems.filter(
      (item) => item.popular === true && !sectioned.has(String(item.id ?? '')),
    );
    const products = (
      popularServices.length > 0 ? popularServices : serviceItems
    )
      .filter((item) => !sectioned.has(String(item.id ?? '')))
      .slice(0, 6);
    // 首页横幅由后台「首页运营」写入 mobile_content.home_banner，后台只保存整张图。
    const bannerImage =
      typeof document(banner).imageUrl === 'string'
        ? String(document(banner).imageUrl)
        : '';
    return {
      hero: {
        title: text('Homfix'),
        subtitle: text(''),
        cta: text('Book now'),
        imageUrl: bannerImage,
        serviceId: first?.id ?? '',
      },
      categories: allCategories,
      primaryCategories,
      shortcuts,
      sections,
      products,
      // 首页「早鸟福利」由后台「营销中心 → 优惠券」配置，只有状态为发放中的才会下发；
      // 后台没有配置时返回空数组，App 首页会隐藏整个板块。
      coupons,
      floors: [
        {
          id: 'services',
          title: text('Services'),
          serviceIds: services.items.map((item) => item.id),
        },
      ],
      cases: (await this.content('cases')) ?? [],
      center:
        centers.find(
          (center) => center.id === document(account.profile).centerId,
        ) ?? centers[0],
      activeOrder: order
        ? {
            id: order.orderNo,
            serviceName: text(order.serviceName),
            state: mobileOrderState(order),
            designFiles: strings(document(order.mobileData).designFiles ?? document(order.taskData).designFiles)
              .filter(file => file.trim()),
            amount: Number(order.amount),
            serviceIcon: (await this.orderServiceIcons([order])).get(order.id),
            icon: document(order.mobileData).cover ?? 'wrench',
            scheduledAt: order.scheduledAt?.toISOString(),
          }
        : null,
    };
  }
}
