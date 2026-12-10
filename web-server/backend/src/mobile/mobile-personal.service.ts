import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MobileAccount } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MobileCatalogService } from './mobile-catalog.service';
import { storeImageDataUrl } from './mobile-uploads';
import { Document, couponTitle, document, json, page, records, required, strings, validityEnd, validityStart, validityStatus } from './mobile.utils';

const MAX_AVATAR_DATA_LENGTH = 900_024;
const AVATAR_DATA_URL = /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[A-Za-z0-9+/]*={0,2}$/;

@Injectable()
export class MobilePersonalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: MobileCatalogService,
  ) {}

  async profile(account: MobileAccount, body?: Document) {
    const profile = document(account.profile);
    if (body) {
      for (const key of ['name', 'email', 'centerId']) {
        if (body[key] !== undefined) profile[key] = required(body[key], key);
      }
      if (body.phone !== undefined && body.phone !== account.phone)
        throw new BadRequestException('Phone changes require verification.');
      if (body.avatar !== undefined) {
        if (
          typeof body.avatar !== 'string' ||
          body.avatar.length > MAX_AVATAR_DATA_LENGTH ||
          !AVATAR_DATA_URL.test(body.avatar)
        ) {
          throw new BadRequestException('Select a valid JPEG or PNG avatar.');
        }
        profile.avatar = await storeImageDataUrl(body.avatar, 'mobile/avatars');
      }
      await this.prisma.mobileAccount.update({
        where: { id: account.id },
        data: {
          profile: json(profile),
          ...(body.email ? { email: String(body.email).toLowerCase() } : {}),
        },
      });
    }
    const state = document(account.state);
    return {
      ...profile,
      id: account.id,
      phone: account.phone,
      addressesCount: records(state.houses).length,
      couponsCount: records(state.coupons).filter((item) => item.status === 'unused').length,
      favoritesCount: strings(state.favorites).length,
    };
  }

  async handle(input: {
    account: MobileAccount;
    method: string;
    path: string[];
    body: Document;
    query: Document;
  }): Promise<unknown> {
    const { account, method, path, body, query } = input;
    const [resource, id, action] = path;
    if (resource === 'profile') return this.profile(account, method === 'PATCH' ? body : undefined);
    const state = document(account.state);
    let result: unknown;
    if (resource === 'houses') result = this.houses({ state, method, id, action, body });
    else if (resource === 'favorites') {
      let favorites = strings(state.favorites);
      if (method === 'POST') {
        await this.catalog.service(id);
        favorites = favorites.includes(id)
          ? favorites.filter((value) => value !== id)
          : [...favorites, id];
        state.favorites = favorites;
        result = { favorited: favorites.includes(id) };
      } else
        result = page(
          (await this.catalog.services()).items.filter((service) =>
            favorites.includes(String(service.id)),
          ),
        );
    } else if (resource === 'footprints')
      result = footprintGroups(
        records(state.footprints).filter((item) => item.serviceId !== undefined),
      );
    else if (resource === 'coupons') {
      // 已领取的券可能来自旧版本（没有有效期字段），按后台券配置补全起止时间
      const rows = await this.prisma.managementRecord.findMany({ where: { module: 'coupons' } });
      const validityById = new Map(rows.map((row) => [row.id, document(row.data).validity]));
      const items = records(state.coupons).map((item) => {
        const validity = validityById.get(String(item.id));
        if (validity === undefined) return item;
        const validFrom = validityStart(validity);
        const expiresAt = validityEnd(validity);
        if (item.validFrom === validFrom && item.expiresAt === expiresAt) return item;
        return { ...item, validFrom, expiresAt };
      });
      result = page(items.filter((item) => !query.status || item.status === query.status));
    }
    else if (resource === 'contracts') {
      const contracts = records(state.contracts);
      result = id ? contracts.find((item) => item.id === id) : page(contracts);
      if (!result) throw new NotFoundException('Contract not found.');
    } else if (resource === 'notifications') {
      const notifications = records(state.notifications);
      if (method === 'POST')
        notifications.forEach((item) => {
          if (id === 'read-all' || item.id === id) item.read = true;
        });
      state.notifications = notifications;
      result =
        id === 'unread-count'
          ? { count: notifications.filter((item) => !item.read).length }
          : method === 'POST'
            ? { success: true }
            : page(notifications);
    } else throw new NotFoundException('Endpoint not found.');
    if (method !== 'GET') await this.save(account.id, state);
    return result;
  }

  /** 领取后台「营销中心 → 优惠券」中发放中且在有效期内的优惠券（每位用户每种券仅可领取一次） */
  async claimCoupon(account: MobileAccount, couponId: string) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      await transaction.$queryRaw`SELECT id FROM management_records WHERE id = ${couponId} FOR UPDATE`;
      const current = await transaction.mobileAccount.findUniqueOrThrow({
        where: { id: account.id },
      });
      const record = await transaction.managementRecord.findFirst({
        where: { id: couponId, module: 'coupons' },
      });
      if (!record) throw new NotFoundException('Coupon not found.');
      const data = document(record.data);
      if (String(data.status ?? '') !== 'ACTIVE')
        throw new BadRequestException('This coupon is not available.');
      const status = validityStatus(data.validity);
      if (status === 'pending') throw new BadRequestException('This coupon is not available yet.');
      if (status === 'expired') throw new BadRequestException('This coupon has expired.');
      const state = document(current.state);
      const coupons = records(state.coupons);
      if (coupons.some((entry) => entry.id === couponId))
        throw new BadRequestException('You have already claimed this coupon.');
      const value = Number(data.value ?? 0);
      const minSpend = Number(data.minSpend ?? 0);
      const coupon = {
        id: couponId,
        code: couponId,
        title: couponTitle(minSpend, value, data),
        value,
        minSpend,
        validFrom: validityStart(data.validity),
        expiresAt: validityEnd(data.validity),
        status: 'unused',
        claimedAt: new Date().toISOString(),
      };
      state.coupons = [coupon, ...coupons];
      await transaction.mobileAccount.update({ where: { id: account.id }, data: { state: json(state) } });
      await transaction.managementRecord.update({
        where: { id: record.id },
        data: { data: json({ ...data, claimed: Number(data.claimed ?? 0) + 1 }) },
      });
      return coupon;
    });
  }

  async save(id: string, state: Document) {
    await this.prisma.mobileAccount.update({ where: { id }, data: { state: json(state) } });
  }

  /** 记录服务浏览足迹：同一服务只保留最近一次，最多保存 50 条 */
  async recordFootprint(account: MobileAccount, service: Document): Promise<void> {
    const serviceId = String(service.id ?? '');
    if (!serviceId) return;
    const state = document(account.state);
    const items = records(state.footprints).filter(
      (item) => String(item.serviceId ?? '') !== serviceId,
    );
    items.unshift({
      serviceId,
      name: document(service.name),
      price: Number(service.price ?? 0),
      icon: String(service.icon ?? 'wrench'),
      visitedAt: new Date().toISOString(),
    });
    state.footprints = items.slice(0, 50);
    await this.save(account.id, state);
  }

  private houses(input: {
    state: Document;
    method: string;
    id?: string;
    action?: string;
    body: Document;
  }) {
    const { state, method, id, action, body } = input;
    let houses = records(state.houses);
    if (method === 'GET') return page(houses);
    const existing = houses.find((item) => item.id === id);
    if (id && !existing) throw new NotFoundException('Address not found.');
    if (method === 'DELETE') houses = houses.filter((item) => item.id !== id);
    else if (action === 'default')
      houses.forEach((item) => {
        item.isDefault = item.id === id;
      });
    else {
      const house = { ...existing, ...body, id: existing?.id ?? randomUUID() };
      for (const key of ['contactName', 'phone', 'addressLine', 'city', 'state', 'postcode'])
        required(house[key as keyof typeof house], key);
      if (body.isDefault)
        houses.forEach((item) => {
          item.isDefault = false;
        });
      houses = existing
        ? houses.map((item) => (item.id === id ? house : item))
        : [...houses, house];
      state.houses = houses;
      return house;
    }
    if (houses.length && !houses.some((item) => item.isDefault)) houses[0].isDefault = true;
    state.houses = houses;
    return method === 'DELETE' ? { success: true } : houses;
  }
}

const FOOTPRINT_GROUPS = [
  { key: 'today', title: { en: 'Today', ms: 'Hari ini', zh: '今天', 'zh-CN': '今天' } },
  { key: 'yesterday', title: { en: 'Yesterday', ms: 'Semalam', zh: '昨天', 'zh-CN': '昨天' } },
  { key: 'earlier', title: { en: 'Earlier', ms: 'Lebih awal', zh: '更早', 'zh-CN': '更早' } },
];

/** 马来西亚时区（UTC+8）的日历日 */
function footprintDay(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 把浏览记录按今天 / 昨天 / 更早分组，App 直接渲染分组结果 */
function footprintGroups(items: Document[]) {
  const now = Date.now();
  const today = footprintDay(new Date(now).toISOString());
  const yesterday = footprintDay(new Date(now - 24 * 60 * 60 * 1000).toISOString());
  const buckets = new Map<string, Document[]>([
    ['today', []],
    ['yesterday', []],
    ['earlier', []],
  ]);
  for (const item of items) {
    const day = footprintDay(String(item.visitedAt ?? ''));
    const key = day && day === today ? 'today' : day && day === yesterday ? 'yesterday' : 'earlier';
    buckets.get(key)?.push(item);
  }
  return FOOTPRINT_GROUPS.map((group) => ({
    key: group.key,
    title: group.title,
    items: buckets.get(group.key) ?? [],
  })).filter((group) => group.items.length > 0);
}
