import { servicePaymentNodes, validatePaymentNodes } from './service-payment-nodes';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ServiceCategory, type ServiceItem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  skipTake,
  toPage,
  type PageResult,
} from '../common/dto/pagination.dto';
import { decimalToNumber } from '../common/utils/number';
import { serviceSkills, validateSkillSelection } from '../common/utils/skills';
import {
  document,
  json,
  strings,
  text,
  type Document,
} from '../mobile/mobile.utils';
import {
  LEGACY_CATEGORY_LABEL,
  legacyCategoryOf,
  readManagedCategories,
  type ManagedCategory,
} from '../common/utils/app-categories';
import type {
  CreateServiceDto,
  QueryServiceDto,
  UpdateServiceDto,
} from './dto/service.dto';
import { readServiceWorkflow, serviceOptions } from './service-workflow';
import { DEFAULT_COMMISSION, readCommission, computeServiceSplit } from './service-commission';

/** 服务项目：基础字段 + mobileData 中维护的商品化信息 */
export type ServiceView = Omit<ServiceItem, 'basePrice'> & ReturnType<typeof readServiceWorkflow> & {
  basePrice: number;
  nameEn: string;
  localizedContent: Document;
  /** 服务简介（中文优先） */
  summary: string;
  /** 详情介绍文字（中文优先） */
  description: string;
  /** 业务类型 */
  businessType: string;
  /** 履约模式 */
  fulfillmentMode: string;
  /** 服务所需技能 */
  skills: string[];
  /** 首页卡片封面 */
  coverImage: string;
  /** 服务图片，App 详情页顶部轮播 */
  images: string[];
  /** 详情介绍图片，App 服务详情长图 */
  detailImages: string[];
  /** 原价，未设置时为 null */
  originalPrice: number | null;
  defaultVisitFee: number;
  /** 质保期文案 */
  warranty: string;
  /** 是否首页推荐 */
  popular: boolean;
  /** 首页展示板块 */
  homeSection: string;
  /** 首页金刚区小图标快捷入口 */
  homeShortcut: boolean;
  /** 首页快捷入口角标 */
  homeShortcutBadge: string;
  /** 首页快捷入口图标地址 */
  homeShortcutIcon: string;
  /** 首页快捷入口排序 */
  homeSort: number | null;
  /** 首页卡片角标 */
  homeBadge: string;
  /** 服务保障标签 */
  features: string[];
  /** 预约流程说明 */
  bookingSteps: string[];
  /** 适用门店（业务中心 id） */
  storeIds: number[];
  /** 付款节点 */
  acceptanceItems: string[];
  acceptanceIssueOptions: string[];
  paymentNodes: Array<{ name: string; percent: number }>;
  /** 服务手工费（RM） */
  laborFee: number;
  /** 设计师分账模式 */
  designerMode: 'FIXED' | 'RATIO';
  designerFixedAmount: number;
  designerRate: number;
  designerBase: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';
  /** 技师分账模式 */
  technicianMode: 'FIXED' | 'RATIO';
  technicianFixedAmount: number;
  technicianRate: number;
  technicianBase: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';
  projectManagerMode: 'FIXED' | 'RATIO';
  projectManagerFixedAmount: number;
  projectManagerRate: number;
  projectManagerBase: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';
};

/** 取多语言文本里的中文（缺失时退回英文） */
function plainText(value: unknown): string {
  if (typeof value === 'string') return value;
  const details = document(value);
  return String(
    details.zh ?? details['zh-CN'] ?? details.en ?? details.ms ?? '',
  );
}

/** 中文内容变更时同步覆盖英文/马来文，避免 App 切换语言后看到旧文案 */
function setLocalized(
  details: Document,
  key: string,
  value: string | undefined,
): void {
  if (value === undefined) return;
  const next = value.trim();
  if (next === plainText(details[key]).trim()) return;
  if (!next) {
    delete details[key];
    return;
  }
  details[key] = text(next);
}

/** 中英文服务名称；英文缺失时回退中文 */
function localizedName(name: string, nameEn?: string): Document {
  const english = nameEn?.trim() || name;
  return { zh: name, 'zh-CN': name, en: english, ms: english };
}

const TRANSLATABLE_SERVICE_FIELDS = {
  acceptanceItems: 200, acceptanceIssueOptions: 200,
  name: 64, summary: 200, description: 4000, warranty: 64,
  homeShortcutBadge: 8, homeBadge: 16, features: 100, bookingSteps: 4000,
} as const;
const SERVICE_TRANSLATION_LOCALES = ['zh-TW', 'en', 'ms'] as const;

function serviceTranslations(details: Document): Document {
  const stored = document(details.localizedContent);
  return Object.fromEntries(Object.keys(TRANSLATABLE_SERVICE_FIELDS).map((key) => {
    const legacy = document(details[key]);
    return [key, { ...Object.fromEntries(SERVICE_TRANSLATION_LOCALES
      .filter((locale) => typeof legacy[locale] === 'string')
      .map((locale) => [locale, legacy[locale]])), ...document(stored[key]) }];
  }));
}

function applyServiceTranslations(details: Document, value: unknown): void {
  if (value === undefined) return;
  const incoming = document(value);
  const translations = serviceTranslations(details);
  for (const [field, limit] of Object.entries(TRANSLATABLE_SERVICE_FIELDS)) {
    const row = document(incoming[field]);
    const result = document(translations[field]);
    for (const locale of SERVICE_TRANSLATION_LOCALES) {
      const translation = row[locale];
      if (translation === undefined) continue;
      const acceptance = field === 'acceptanceItems' || field === 'acceptanceIssueOptions';
      if (acceptance || field === 'features' || field === 'bookingSteps') {
        if (!Array.isArray(translation) || (acceptance ? translation.length !== acceptanceItems(details[field]).length : translation.length > 30) ||
            translation.some((item) => typeof item !== 'string' || item.length > limit)) {
          throw new BadRequestException('Invalid service translation list.');
        }
        const list = translation.map((item: string) => item.trim());
        result[locale] = acceptance ? list : list.filter(Boolean);
      } else {
        if (typeof translation !== 'string' || translation.length > limit) {
          throw new BadRequestException('Invalid service translation.');
        }
        result[locale] = translation.trim();
      }
    }
    translations[field] = result;
  }
  details.localizedContent = translations;
}

function stringOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function booleanOf(value: unknown): boolean {
  return value === true;
}

/** 新建服务时按分类自动生成编码，如 AC-001、PB-002 */
const CATEGORY_CODE_PREFIX: Record<ServiceCategory, string> = {
  AIRCON: 'AC',
  PLUMBING: 'PB',
  ELECTRICAL: 'EL',
  CLEANING: 'CL',
  FURNITURE: 'FN',
  APPLIANCE: 'AP',
};

/** 服务分类汇总（分类管理页） */
export interface ServiceCategoryView {
  /** 「分类管理」中的分类标识，空字符串表示未分类 */
  categoryId: string;
  /** 分类名称（多语言） */
  name: Record<string, string>;
  color: string;
  /** 服务项数量 */
  itemCount: number;
  /** 已上架数量 */
  enabledCount: number;
  /** 最低价（RM） */
  minPrice: number;
  /** 最高价（RM） */
  maxPrice: number;
  /** 累计订单量 */
  orderCount: number;
}

/** 服务区域汇总 */
export interface ServiceAreaView {
  city: string;
  serviceCount: number;
  technicianCount: number;
  orderCount: number;
}

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  /** @param scopedCity 业务中心账号只能看到本中心已开通的服务项 */
  async list(
    query: QueryServiceDto,
    scopedCity?: string,
  ): Promise<PageResult<ServiceView>> {
    const where: Prisma.ServiceItemWhereInput = {
      categoryId: query.categoryId,
      category: query.category,
      cities: scopedCity ? { has: scopedCity } : undefined,
      OR: query.keyword
        ? [
            { name: { contains: query.keyword, mode: 'insensitive' } },
            { code: { contains: query.keyword, mode: 'insensitive' } },
          ]
        : undefined,
    };
    if (query.businessType) {
      // 未配置业务类型的旧服务沿用下单时的分类判断。
      const path = ['businessType'];
      where.AND = {
        OR: [
          { mobileData: { path, equals: query.businessType } },
          {
            AND: [
              { OR: [
                { mobileData: { path, equals: Prisma.AnyNull } },
                { mobileData: { path, equals: '' } },
              ] },
              query.businessType === 'RENOVATION'
                ? { categoryId: 'renovation' }
                : { OR: [{ categoryId: null }, { categoryId: { not: 'renovation' } }] },
            ],
          },
        ],
      };
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.serviceItem.findMany({
        where,
        orderBy: { id: 'asc' },
        ...skipTake(query),
      }),
      this.prisma.serviceItem.count({ where }),
    ]);
    return toPage(rows.map(toView), total, query);
  }

  private validateCommission(details: unknown, businessType: string, price: number): void {
    const commission = readCommission(details);
    const designerRate =
      commission.designerMode === 'RATIO' && commission.designerBase === 'ORDER_TOTAL'
        ? commission.designerRate
        : 0;
    const technicianRate =
      commission.technicianMode === 'RATIO' && commission.technicianBase === 'ORDER_TOTAL'
        ? commission.technicianRate
        : 0;
    const managerRate = businessType === 'RENOVATION' && commission.projectManagerMode === 'RATIO' &&
      commission.projectManagerBase === 'ORDER_TOTAL' ? commission.projectManagerRate : 0;
    if (designerRate + technicianRate + managerRate > 100 ||
        computeServiceSplit(commission, price, undefined, Number(document(details).defaultVisitFee) || 0,
          businessType === 'RENOVATION').platformAmount < 0) {
      throw new BadRequestException('服务分账金额超过订单总额，请调整费用配置');
    }
  }

  async create(dto: CreateServiceDto): Promise<ServiceView> {
    const managed = await this.resolveCategory(dto.categoryId);
    const legacy = legacyCategoryOf(managed.id);
    const businessType = serviceBusinessType(dto.businessType, managed.id);
    const name = dto.name.trim();
    const details: Document = {
      name: localizedName(name, dto.nameEn),
      skills: dto.skills ? await validateSkillSelection(this.prisma, dto.skills) : [],
      images: dto.images ?? [],
      detailImages: dto.detailImages ?? [],
      features: dto.features ?? [],
      bookingSteps: dto.bookingSteps ?? [],
      storeIds: dto.storeIds ?? [],
      acceptanceItems: acceptanceItems(dto.acceptanceItems),
      acceptanceIssueOptions: acceptanceItems(dto.acceptanceIssueOptions),
      defaultVisitFee: dto.defaultVisitFee ?? 20,
      paymentNodes: dto.paymentNodes === undefined
        ? servicePaymentNodes(undefined, businessType)
        : validatePaymentNodes(dto.paymentNodes, businessType),
      popular: dto.popular === true,
      laborFee: dto.laborFee ?? DEFAULT_COMMISSION.laborFee,
      designerMode: dto.designerMode ?? DEFAULT_COMMISSION.designerMode,
      designerFixedAmount:
        dto.designerFixedAmount ?? DEFAULT_COMMISSION.designerFixedAmount,
      designerRate: dto.designerRate ?? DEFAULT_COMMISSION.designerRate,
      designerBase: dto.designerBase ?? DEFAULT_COMMISSION.designerBase,
      technicianMode: dto.technicianMode ?? DEFAULT_COMMISSION.technicianMode,
      technicianFixedAmount:
        dto.technicianFixedAmount ?? DEFAULT_COMMISSION.technicianFixedAmount,
      technicianRate:
        dto.technicianRate ?? DEFAULT_COMMISSION.technicianRate,
      technicianBase:
        dto.technicianBase ?? DEFAULT_COMMISSION.technicianBase,
      projectManagerMode: businessType === 'RENOVATION' ? (dto.projectManagerMode ?? DEFAULT_COMMISSION.projectManagerMode) : 'RATIO',
      projectManagerFixedAmount: businessType === 'RENOVATION' ? (dto.projectManagerFixedAmount ?? 0) : 0,
      projectManagerRate: businessType === 'RENOVATION' ? (dto.projectManagerRate ?? 0) : 0,
      projectManagerBase: businessType === 'RENOVATION' ? (dto.projectManagerBase ?? DEFAULT_COMMISSION.projectManagerBase) : 'ORDER_TOTAL',
    };
    this.validateCommission(details, businessType, dto.basePrice);
    applyServiceTranslations(details, dto.localizedContent);
    setLocalized(details, 'summary', dto.summary);
    setLocalized(details, 'description', dto.description);
    if (dto.businessType) details.businessType = dto.businessType;
    if (dto.fulfillmentMode) details.fulfillmentMode = dto.fulfillmentMode;
    if (dto.coverImage) details.coverImage = dto.coverImage;
    if (dto.originalPrice !== undefined)
      details.originalPrice = dto.originalPrice;
    if (dto.defaultVisitFee !== undefined) details.defaultVisitFee = dto.defaultVisitFee ?? 0;
    if (dto.urgentCalloutFee != null) details.urgentCalloutFee = dto.urgentCalloutFee;
    if (dto.inspectionItems != null) details.inspectionItems = serviceOptions(dto.inspectionItems);
    if (dto.possibleProblems != null) details.possibleProblems = serviceOptions(dto.possibleProblems);
    if (dto.quoteRecommendations != null) {
      details.quoteRecommendations = serviceOptions(dto.quoteRecommendations);
    }
    if (dto.warranty) details.warranty = dto.warranty;
    if (dto.homeSection) details.homeSection = dto.homeSection;
    if (dto.homeShortcut !== undefined) details.homeShortcut = dto.homeShortcut;
    if (dto.homeShortcutBadge)
      details.homeShortcutBadge = dto.homeShortcutBadge;
    if (dto.homeShortcutIcon) details.homeShortcutIcon = dto.homeShortcutIcon;
    if (dto.homeSort !== undefined) details.homeSort = dto.homeSort;
    if (dto.homeBadge) details.homeBadge = dto.homeBadge;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = await this.nextCode(legacy);
      try {
        const created = await this.prisma.serviceItem.create({
          data: {
            name,
            category: legacy,
            categoryId: managed.id,
            code,
            basePrice: new Prisma.Decimal(dto.basePrice),
            durationMin: dto.durationMin,
            cities: dto.cities,
            enabled: dto.enabled ?? true,
            mobileData: json(details),
          },
        });
        return toView(created);
      } catch (error) {
        const duplicated =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002';
        if (!duplicated || attempt === 4) throw error;
      }
    }
    throw new ConflictException('服务编码生成失败，请稍后重试');
  }

  /** 校验分类标识必须存在于「分类管理」中 */
  private async resolveCategory(categoryId: string): Promise<ManagedCategory> {
    const categories = await readManagedCategories(this.prisma);
    if (categories.length === 0) {
      throw new BadRequestException(
        '还没有服务分类，请先在「分类管理」中新增分类',
      );
    }
    const matched = categories.find((item) => item.id === categoryId);
    if (!matched) throw new BadRequestException('请选择有效的服务分类');
    return matched;
  }

  /** 按分类前缀 + 序号生成编码，忽略人工指定的编码 */
  private async nextCode(category: ServiceCategory): Promise<string> {
    const prefix = CATEGORY_CODE_PREFIX[category];
    const rows = await this.prisma.serviceItem.findMany({
      where: { code: { startsWith: `${prefix}-` } },
      select: { code: true },
    });
    const max = rows.reduce((acc, row) => {
      const matched = /-(\d+)$/.exec(row.code);
      return matched ? Math.max(acc, Number(matched[1])) : acc;
    }, 0);
    return `${prefix}-${String(max + 1).padStart(3, '0')}`;
  }

  async update(id: number, dto: UpdateServiceDto): Promise<ServiceView> {
    const exists = await this.prisma.serviceItem.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('服务项目不存在');
    const managed = dto.categoryId
      ? await this.resolveCategory(dto.categoryId)
      : null;
    const name = dto.name?.trim();
    if (dto.name !== undefined && !name)
      throw new BadRequestException('服务名称不能为空');

    const details = document(exists.mobileData);
    const renamed = name !== undefined && name !== exists.name;
    const finalName = name ?? exists.name;
    const previousName = document(details.name);
    const englishName =
      dto.nameEn?.trim() ||
      (renamed ? finalName : String(previousName.en ?? '').trim() || finalName);
    details.name = {
      ...previousName,
      zh: finalName,
      'zh-CN': finalName,
      en: englishName,
      ms:
        (dto.nameEn !== undefined
          ? englishName
          : String(previousName.ms ?? '').trim()) || englishName,
    };
    setLocalized(details, 'summary', dto.summary);
    setLocalized(details, 'description', dto.description);
    if (dto.businessType !== undefined) details.businessType = dto.businessType;
    if (dto.fulfillmentMode !== undefined)
      details.fulfillmentMode = dto.fulfillmentMode;
    if (dto.skills !== undefined) {
      details.skills = await validateSkillSelection(this.prisma, dto.skills, serviceSkills(details));
    }
    if (dto.coverImage !== undefined) details.coverImage = dto.coverImage;
    if (dto.images !== undefined) details.images = dto.images;
    if (dto.detailImages !== undefined) details.detailImages = dto.detailImages;
    if (dto.originalPrice !== undefined)
      details.originalPrice = dto.originalPrice;
    if (dto.defaultVisitFee !== undefined) details.defaultVisitFee = dto.defaultVisitFee ?? 0;
    if (dto.urgentCalloutFee != null) details.urgentCalloutFee = dto.urgentCalloutFee;
    if (dto.inspectionItems != null) details.inspectionItems = serviceOptions(dto.inspectionItems);
    if (dto.possibleProblems != null) details.possibleProblems = serviceOptions(dto.possibleProblems);
    if (dto.quoteRecommendations != null) {
      details.quoteRecommendations = serviceOptions(dto.quoteRecommendations);
    }
    if (dto.warranty !== undefined) details.warranty = dto.warranty;
    if (dto.popular !== undefined) details.popular = dto.popular;
    if (dto.homeSection !== undefined) details.homeSection = dto.homeSection;
    if (dto.homeShortcut !== undefined) details.homeShortcut = dto.homeShortcut;
    if (dto.homeShortcutBadge !== undefined)
      details.homeShortcutBadge = dto.homeShortcutBadge;
    if (dto.homeShortcutIcon !== undefined)
      details.homeShortcutIcon = dto.homeShortcutIcon;
    if (dto.homeSort !== undefined) details.homeSort = dto.homeSort;
    if (dto.homeBadge !== undefined) details.homeBadge = dto.homeBadge;
    if (dto.features !== undefined) details.features = dto.features;
    if (dto.bookingSteps !== undefined) details.bookingSteps = dto.bookingSteps;
    if (dto.storeIds !== undefined) details.storeIds = dto.storeIds;
    for (const field of ['acceptanceItems', 'acceptanceIssueOptions'] as const) {
      if (dto[field] === undefined) continue;
      const previous = acceptanceItems(details[field]);
      const next = acceptanceItems(dto[field]);
      const stored = document(document(details.localizedContent)[field]);
      for (const locale of SERVICE_TRANSLATION_LOCALES) {
        const list = stored[locale];
        if (Array.isArray(list)) stored[locale] = next.map(item => list[previous.indexOf(item)] ?? '');
      }
      details[field] = next;
    }
    applyServiceTranslations(details, dto.localizedContent);
    if (dto.paymentNodes !== undefined) {
      const categoryId = dto.categoryId === undefined ? exists.categoryId : dto.categoryId;
      details.paymentNodes = validatePaymentNodes(dto.paymentNodes, serviceBusinessType(details.businessType, categoryId));
    }
    if (dto.laborFee !== undefined) details.laborFee = dto.laborFee;
    if (dto.designerMode !== undefined) details.designerMode = dto.designerMode;
    if (dto.designerFixedAmount !== undefined)
      details.designerFixedAmount = dto.designerFixedAmount;
    if (dto.designerRate !== undefined) details.designerRate = dto.designerRate;
    if (dto.designerBase !== undefined) details.designerBase = dto.designerBase;
    if (dto.technicianMode !== undefined)
      details.technicianMode = dto.technicianMode;
    if (dto.technicianFixedAmount !== undefined)
      details.technicianFixedAmount = dto.technicianFixedAmount;
    if (dto.technicianRate !== undefined)
      details.technicianRate = dto.technicianRate;
    if (dto.technicianBase !== undefined)
      details.technicianBase = dto.technicianBase;
    const nextBusinessType = serviceBusinessType(details.businessType, dto.categoryId ?? exists.categoryId);
    if (nextBusinessType === 'RENOVATION') {
      if (dto.projectManagerMode !== undefined) details.projectManagerMode = dto.projectManagerMode;
      if (dto.projectManagerFixedAmount !== undefined) details.projectManagerFixedAmount = dto.projectManagerFixedAmount;
      if (dto.projectManagerRate !== undefined) details.projectManagerRate = dto.projectManagerRate;
      if (dto.projectManagerBase !== undefined) details.projectManagerBase = dto.projectManagerBase;
    } else {
      details.projectManagerMode = 'RATIO';
      details.projectManagerFixedAmount = 0;
      details.projectManagerRate = 0;
      details.projectManagerBase = 'ORDER_TOTAL';
    }
    this.validateCommission(details, nextBusinessType,
      dto.basePrice ?? Number(exists.basePrice));

    const updated = await this.prisma.serviceItem.update({
      where: { id },
      data: {
        name,
        categoryId:
          managed?.id ?? (dto.categoryId === undefined ? undefined : null),
        category: managed ? legacyCategoryOf(managed.id) : dto.category,
        basePrice:
          dto.basePrice === undefined
            ? undefined
            : new Prisma.Decimal(dto.basePrice),
        durationMin: dto.durationMin,
        cities: dto.cities,
        enabled: dto.enabled,
        mobileData: json(details),
      },
    });
    return toView(updated);
  }

  async remove(id: number): Promise<{ id: number }> {
    const exists = await this.prisma.serviceItem.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('服务项目不存在');
    await this.prisma.serviceItem.delete({ where: { id } });
    return { id };
  }

  /**
   * 分类管理：以「分类管理」里的分类为主表，汇总服务项数量、价格区间与订单量。
   * 服务项引用了已删除的分类时，会以「未分类」追加在末尾。
   */
  async categories(): Promise<ServiceCategoryView[]> {
    const [categories, services, orders] = await Promise.all([
      readManagedCategories(this.prisma),
      this.prisma.serviceItem.findMany({
        select: {
          name: true,
          category: true,
          categoryId: true,
          basePrice: true,
          enabled: true,
        },
      }),
      this.prisma.order.groupBy({
        by: ['serviceName'],
        where: { status: { not: 'CANCELLED' } },
        _count: { _all: true },
      }),
    ]);

    const orderMap = new Map(
      orders.map((row) => [row.serviceName, row._count._all]),
    );
    const map = new Map<string, ServiceCategoryView>();
    const ensure = (
      categoryId: string,
      name: Record<string, string>,
      color: string,
    ) => {
      let entry = map.get(categoryId);
      if (!entry) {
        entry = {
          categoryId,
          name,
          color,
          itemCount: 0,
          enabledCount: 0,
          minPrice: Number.MAX_SAFE_INTEGER,
          maxPrice: 0,
          orderCount: 0,
        };
        map.set(categoryId, entry);
      }
      return entry;
    };

    // 先按分类管理中的顺序建表，没有服务项的分类也返回 0
    categories.forEach((category) =>
      ensure(category.id, category.name, category.color),
    );

    for (const item of services) {
      const managed = categories.find(
        (category) => category.id === item.categoryId,
      );
      const categoryId = managed?.id ?? item.categoryId ?? '';
      const entry = ensure(
        categoryId,
        managed?.name ?? {
          zh: categoryId ? categoryId : LEGACY_CATEGORY_LABEL[item.category],
        },
        managed?.color ?? '#EFF8F2',
      );
      const price = decimalToNumber(item.basePrice);
      entry.itemCount += 1;
      if (item.enabled) entry.enabledCount += 1;
      entry.minPrice = Math.min(entry.minPrice, price);
      entry.maxPrice = Math.max(entry.maxPrice, price);
      entry.orderCount += orderMap.get(item.name) ?? 0;
    }

    return [...map.values()].map((entry) => ({
      ...entry,
      minPrice: entry.itemCount ? entry.minPrice : 0,
    }));
  }

  /** 按城市汇总服务覆盖、师傅数和订单数 */
  async areas(): Promise<ServiceAreaView[]> {
    const [services, technicians, orders] = await Promise.all([
      this.prisma.serviceItem.findMany({
        where: { enabled: true },
        select: { cities: true },
      }),
      this.prisma.technician.groupBy({ by: ['city'], _count: { _all: true } }),
      this.prisma.order.groupBy({ by: ['city'], _count: { _all: true } }),
    ]);

    const map = new Map<string, ServiceAreaView>();
    const ensure = (city: string): ServiceAreaView => {
      let entry = map.get(city);
      if (!entry) {
        entry = { city, serviceCount: 0, technicianCount: 0, orderCount: 0 };
        map.set(city, entry);
      }
      return entry;
    };
    services.forEach((service) =>
      service.cities.forEach((city) => (ensure(city).serviceCount += 1)),
    );
    technicians.forEach(
      (row) => (ensure(row.city).technicianCount = row._count._all),
    );
    orders.forEach((row) => (ensure(row.city).orderCount = row._count._all));

    return [...map.values()].sort((a, b) => b.orderCount - a.orderCount);
  }
}

function serviceBusinessType(type: unknown, categoryId: string | null): string {
  return stringOf(type) || (categoryId === 'renovation' ? 'RENOVATION' : 'REPAIR');
}

function toView(item: ServiceItem): ServiceView {
  const details = document(item.mobileData);
  const businessType = serviceBusinessType(details.businessType, item.categoryId);
  const name = document(details.name);
  const originalPriceRaw = Number(details.originalPrice);
  return {
    ...item,
    basePrice: decimalToNumber(item.basePrice),
    nameEn: stringOf(name.en),
    localizedContent: serviceTranslations(details),
    summary: plainText(details.summary),
    description: plainText(details.description),
    businessType,
    fulfillmentMode: stringOf(details.fulfillmentMode),
    skills: strings(details.skills),
    coverImage: stringOf(details.coverImage),
    images: strings(details.images),
    detailImages: strings(details.detailImages),
    originalPrice:
      details.originalPrice === undefined ||
      details.originalPrice === null ||
      !Number.isFinite(originalPriceRaw)
        ? null
        : originalPriceRaw,
    defaultVisitFee: typeof details.defaultVisitFee === 'number' ? details.defaultVisitFee : 0,
    warranty: stringOf(details.warranty),
    popular: booleanOf(details.popular),
    homeSection: stringOf(details.homeSection),
    homeShortcut: booleanOf(details.homeShortcut),
    homeShortcutBadge: stringOf(details.homeShortcutBadge),
    homeShortcutIcon: stringOf(details.homeShortcutIcon),
    homeSort:
      details.homeSort === undefined ||
      details.homeSort === null ||
      !Number.isFinite(Number(details.homeSort))
        ? null
        : Number(details.homeSort),
    homeBadge: stringOf(details.homeBadge),
    features: strings(details.features),
    bookingSteps: strings(details.bookingSteps),
    storeIds: Array.isArray(details.storeIds)
      ? details.storeIds.map(Number).filter((id) => Number.isInteger(id))
      : [],
    acceptanceItems: acceptanceItems(details.acceptanceItems),
    acceptanceIssueOptions: acceptanceItems(details.acceptanceIssueOptions),
    paymentNodes: servicePaymentNodes(details.paymentNodes, businessType),
    ...readServiceWorkflow(details),
    ...readCommission(details),
  };
}

function acceptanceItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim()).filter(Boolean))];
}
