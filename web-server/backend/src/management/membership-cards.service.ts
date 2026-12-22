import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type CardService = { serviceId: number; uses: number };

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function integer(value: unknown, label: string, min: number, max = 1_000_000): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequestException(`${label} 必须是 ${min}–${max} 的整数`);
  }
  return value;
}

function text(value: unknown, max: number): string {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) throw new BadRequestException(`文字最多 ${max} 字`);
  return value.trim();
}

@Injectable()
export class MembershipCardsService {
  constructor(private readonly prisma: PrismaService) {}

  options() {
    return this.prisma.serviceItem.findMany({
      where: { enabled: true },
      select: { id: true, name: true, cities: true, category: true, durationMin: true, basePrice: true, mobileData: true },
      orderBy: { name: 'asc' },
    });
  }

  async list(customer = false, language = 'en') {
    const cards = await this.prisma.membershipCard.findMany({
      where: customer ? { published: true } : undefined,
      orderBy: { id: 'desc' },
    });
    const services = new Map((await this.options()).map((item) => [item.id, item]));
    const locale = language.toLowerCase().startsWith('zh-tw') ? 'zh-TW' : language.toLowerCase().split('-')[0];
    return cards.flatMap<Record<string, unknown>>((card) => {
      const scope = (card.services as CardService[]).flatMap((entry) => {
        const item = services.get(entry.serviceId);
        if (!item && customer) return [];
        const localized = object(object(item?.mobileData).localizedContent);
        const name = object(localized.name)[locale];
        return [{ ...entry, name: (customer && typeof name === 'string' && name) || item?.name || `#${entry.serviceId}`, cities: item?.cities ?? [], category: item?.category, durationMin: item?.durationMin }];
      });
      if (!customer) return [{ ...card, services: scope }];
      if (!scope.length) return [];
      const { id, names, kind, validityDays, totalUses, priceCents, listPriceCents, stock, purchaseLimit, rules, terms } = card;
      const name = object(names)[locale] || object(names).zh;
      return [{ id, name, kind, validityDays, totalUses, priceCents, listPriceCents, soldOut: stock === 0, purchaseLimit, rules, terms, services: scope }];
    });
  }

  async save(input: unknown, id?: number) {
    const body = object(input);
    const inputNames = object(body.names);
    const names = Object.fromEntries(['zh', 'zh-TW', 'en', 'ms'].map((locale) => [locale, text(inputNames[locale], 100)]));
    if (!names.zh) throw new BadRequestException('请填写简体中文名称');
    if (body.kind !== 'annual' && body.kind !== 'quarterly' && body.kind !== 'custom') {
      throw new BadRequestException('请选择卡类型');
    }
    const totalUses = integer(body.totalUses, '总次数', 1, 10_000);
    const priceCents = integer(body.priceCents, '售价（分）', 1, 99_999_999);
    const listPriceCents = body.listPriceCents == null ? null : integer(body.listPriceCents, '划线价（分）', priceCents, 99_999_999);
    if (!Array.isArray(body.services) || body.services.length > 500) throw new BadRequestException('适用服务列表无效');
    const services = body.services.map((value: unknown) => {
      const row = object(value);
      return { serviceId: integer(row.serviceId, '服务 ID', 1, 2_147_483_647), uses: integer(row.uses, '消耗次数', 1, totalUses) };
    });
    await this.validateScope(services, body.published === true);
    const data = {
      names, kind: body.kind, published: body.published === true,
      validityDays: integer(body.validityDays, '有效期', 1, 3650), totalUses, priceCents, listPriceCents,
      stock: body.stock == null ? null : integer(body.stock, '库存', 0),
      purchaseLimit: body.purchaseLimit == null ? null : integer(body.purchaseLimit, '每人限购', 1),
      services, rules: text(body.rules, 2000), terms: text(body.terms, 2000),
    };
    if (id == null) return this.prisma.membershipCard.create({ data });
    return this.prisma.membershipCard.update({ where: { id }, data }).catch(this.handleMissing);
  }

  async setPublished(id: number, published: boolean) {
    if (published) {
      const card = await this.prisma.membershipCard.findUnique({ where: { id } });
      if (!card) throw new NotFoundException('会员卡不存在');
      await this.validateScope(card.services as CardService[], true);
    }
    return this.prisma.membershipCard.update({ where: { id }, data: { published } }).catch(this.handleMissing);
  }

  async remove(id: number) {
    const result = await this.prisma.membershipCard.deleteMany({ where: { id, published: false } });
    if (!result.count) throw new BadRequestException('只能删除已下架的会员卡');
    return { id };
  }

  private async validateScope(services: CardService[], published: boolean) {
    const ids = services.map(({ serviceId }) => serviceId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('适用服务不能重复');
    if (published && !ids.length) throw new BadRequestException('上架前请至少添加一个适用服务');
    if (published && await this.prisma.serviceItem.count({ where: { id: { in: ids }, enabled: true } }) !== ids.length) {
      throw new BadRequestException('请移除已停用或不存在的服务');
    }
  }

  private handleMissing(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new NotFoundException('会员卡不存在');
    }
    throw error;
  }
}
