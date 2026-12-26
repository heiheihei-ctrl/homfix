import { geocodeChinaAddress, suggestChinaAddresses } from './mobile-amap-geocode';
import { coordinates, serviceAddress } from './mobile-arrival';
import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { MobileAccount, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MobileCatalogService } from './mobile-catalog.service';
import { storeImageDataUrl } from './mobile-uploads';
import { Document, couponTitle, document, json, page, phoneNumber, records, required, strings, validityEnd, validityStart, validityStatus } from './mobile.utils';

const MAX_AVATAR_DATA_LENGTH = 900_024;
const MAX_DISPLAY_NAME_LENGTH = 60;
const AVATAR_DATA_URL = /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[A-Za-z0-9+/]*={0,2}$/;
const RECOVERY_WINDOW = 60 * 60 * 1000;
const MAX_RECOVERY_PER_EMAIL = 3;
const MAX_RECOVERY_PER_ORIGIN = 40;

@Injectable()
export class MobilePersonalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: MobileCatalogService,
  ) {}

  async requestRecovery(body: Document, ip?: string) {
    const accountId = required(body.accountId, 'accountId');
    const rawPhone = required(body.phone, 'phone');
    const email = required(body.email, 'email').toLowerCase();
    const issue = required(body.issue, 'issue');
    if (!/^[a-z0-9_-]{1,64}$/i.test(accountId) || !/^[+\d\s()-]{9,26}$/.test(rawPhone) ||
        issue.length > 1000 || email.length > 254 ||
        !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
      throw new BadRequestException({ code: 'recovery_invalid', message: 'Check the recovery details.' });
    }
    const phone = phoneNumber(rawPhone);
    const origin = createHash('sha256').update(ip ?? 'unknown').digest('hex');
    const requestKey = createHash('sha256').update(JSON.stringify([accountId, phone, email, issue])).digest('hex');
    const recent = { module: 'tickets', createdAt: { gte: new Date(Date.now() - RECOVERY_WINDOW) } };
    const limited = () => new HttpException(
      { code: 'recovery_limited', message: 'Too many recovery requests.' }, HttpStatus.TOO_MANY_REQUESTS,
    );
    try {
      await this.prisma.$transaction(async (database) => {
        const duplicate = await database.managementRecord.findFirst({
          where: { ...recent, data: { path: ['recoveryRequest'], equals: requestKey } },
          select: { id: true },
        });
        if (duplicate) return;
        const forEmail = await database.managementRecord.count({
          where: { ...recent, data: { path: ['recoveryEmail'], equals: email } },
        });
        const forOrigin = await database.managementRecord.count({
          where: { ...recent, data: { path: ['recoveryOrigin'], equals: origin } },
        });
        if (forEmail >= MAX_RECOVERY_PER_EMAIL || forOrigin >= MAX_RECOVERY_PER_ORIGIN) throw limited();
        await database.managementRecord.create({
          data: {
            module: 'tickets',
            data: json({
              name: '账号找回申请',
              status: 'OPEN',
              priority: 'MEDIUM',
              note: `账号 ID：${accountId}\n原绑定手机号：${phone}\n联系邮箱：${email}\n问题说明：${issue}`,
              recoveryEmail: email,
              recoveryOrigin: origin,
              recoveryRequest: requestKey,
            }),
          },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') throw limited();
      throw error;
    }
    return { email };
  }

  async profile(account: MobileAccount, body?: Document) {
    let profile = document(account.profile);
    if (body) {
      const changes: Document = {};
      for (const key of ['name', 'centerId']) {
        if (body[key] !== undefined) changes[key] = required(body[key], key);
      }
      if (typeof changes.name === 'string' && changes.name.length > MAX_DISPLAY_NAME_LENGTH) {
        throw new BadRequestException('Display name is too long.');
      }
      if (account.kind === 'worker' && body.nickname !== undefined) {
        const nickname = required(body.nickname, 'nickname');
        if (nickname.length > MAX_DISPLAY_NAME_LENGTH) {
          throw new BadRequestException('Display name is too long.');
        }
        changes.nickname = nickname;
        changes.name = nickname;
      }
      if (body.gender !== undefined) {
        if (body.gender !== 'male' && body.gender !== 'female') {
          throw new BadRequestException('Select a valid gender.');
        }
        changes.gender = body.gender;
      }
      if (body.phone !== undefined && body.phone !== account.phone)
        throw new BadRequestException('Phone changes require verification.');
      if (body.email !== undefined && body.email !== (account.email ?? profile.email))
        throw new BadRequestException('Email changes require verification.');
      if (body.avatar !== undefined) {
        if (
          typeof body.avatar !== 'string' ||
          body.avatar.length > MAX_AVATAR_DATA_LENGTH ||
          !AVATAR_DATA_URL.test(body.avatar)
        ) {
          throw new BadRequestException('Select a valid JPEG or PNG avatar.');
        }
        changes.avatar = await storeImageDataUrl(body.avatar, 'mobile/avatars');
      }
      if (Object.keys(changes).length) {
        const [updated] = await this.prisma.$transaction(async db => {
          if (account.kind === 'worker' && typeof changes.nickname === 'string') {
            await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
            const current = await db.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
            if (!current.technicianId) throw new NotFoundException('Worker not found.');
            await db.technician.update({ where: { id: current.technicianId }, data: { name: changes.nickname } });
          }
          if (account.kind === 'worker' && changes.gender !== undefined) {
            await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
            const current = await db.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
            if (changes.gender !== document(current.profile).gender && await db.managementRecord.findFirst({
              where: { module: 'worker-credentials', AND: [
                { data: { path: ['kind'], equals: 'real-name' } },
                { OR: [current.technicianId, String(current.technicianId)].map(value => ({
                  data: { path: ['technicianId'], equals: value ?? -1 },
                })) },
                { OR: ['APPROVED', 'PENDING'].map(status => ({ data: { path: ['status'], equals: status } })) },
              ] },
            })) throw new BadRequestException('Gender is locked during and after verification.');
          }
          return db.$queryRaw<{ profile: unknown }[]>`
            UPDATE mobile_accounts SET profile = profile || ${JSON.stringify(changes)}::jsonb
            WHERE id = ${account.id} RETURNING profile
          `;
        });
        if (!updated) throw new NotFoundException('Account not found.');
        profile = document(updated.profile);
      }
    }
    const state = document(account.state);
    return {
      ...profile,
      id: account.id,
      phone: account.phone,
      email: account.email ?? (typeof profile.email === 'string' ? profile.email : ''),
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
    const [resource, id] = path;
    if (resource === 'profile') return this.profile(account, method === 'PATCH' ? body : undefined);
    if (resource === 'houses' && id === 'suggestions' && method === 'GET') {
      return suggestChinaAddresses(query);
    }
    if (resource === 'favorites' && method === 'POST') await this.catalog.service(id);
    const run = (current: MobileAccount) => this.handleState(current, method, path, body, query);
    return method === 'GET' ? run(account) : this.updateState(account.id, run);
  }

  private async handleState(account: MobileAccount, method: string, path: string[], body: Document, query: Document) {
    const [resource, id, action] = path;
    const state = document(account.state);
    let result: unknown;
    if (resource === 'houses') result = await this.houses({ state, method, id, action, body });
    else if (resource === 'favorites') {
      let favorites = strings(state.favorites);
      if (method === 'POST') {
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

  async updateState<T>(id: string, mutate: (current: MobileAccount, db: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${id} FOR UPDATE`;
      const current = await db.mobileAccount.findUniqueOrThrow({ where: { id } });
      const result = await mutate(current, db);
      await db.mobileAccount.update({ where: { id }, data: { state: json(current.state) } });
      return result;
    }, { timeout: 15_000 });
  }

  /** 记录服务浏览足迹：同一服务只保留最近一次，最多保存 50 条 */
  async recordFootprint(account: MobileAccount, service: Document): Promise<void> {
    const serviceId = String(service.id ?? '');
    if (!serviceId) return;
    await this.updateState(account.id, async current => {
      const state = document(current.state);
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
    });
  }

  private async houses(input: {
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
      const house: Document = { id: existing?.id ?? randomUUID() };
      for (const [key, limit] of Object.entries({
        label: 64, contactName: 64, phone: 24, addressLine: 200, countryCode: 2,
        streetAddress: 200, unit: 64, city: 32, state: 64, postcode: 12,
      })) {
        const value = body[key] === undefined ? existing?.[key] : body[key];
        if (value === undefined) continue;
        if (typeof value !== 'string' || value.length > limit || value.includes('\0')) {
          throw new BadRequestException('Invalid address field: ' + key);
        }
        house[key] = value.trim();
      }
      house.isDefault = body.isDefault === undefined ? existing?.isDefault === true : body.isDefault === true;
      validateHouseAddress(house, existing);
      if (serviceAddress(house).length > 200) throw new BadRequestException('Service address is too long.');
      const locationChanged = !existing || serviceAddress(house) !== serviceAddress(existing) ||
        (house.streetAddress ?? house.addressLine) !== (existing.streetAddress ?? existing.addressLine) ||
        ['city', 'state', 'countryCode'].some((key) => house[key] !== existing[key]);
      const point = (locationChanged ? null : coordinates(existing ?? {})) ??
        await geocodeChinaAddress(serviceAddress(house), house);
      delete house.latitude;
      delete house.longitude;
      if (point) Object.assign(house, point);
      if (house.isDefault)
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

function validateHouseAddress(house: Document, existing?: Document) {
  for (const key of ['contactName', 'phone', 'addressLine']) required(house[key], key);
  const country = house.countryCode;
  if (country === undefined) {
    for (const key of ['city', 'state', 'postcode']) required(house[key], key);
    return;
  }
  if (country !== 'MY' && country !== 'CN' && country !== 'SG') {
    throw new BadRequestException('Select a supported country or region.');
  }
  if (country === 'SG') {
    house.city = 'Singapore';
    house.state = '';
  } else {
    required(house.city, 'city');
    required(house.state, 'state');
  }
  const postal = typeof house.postcode === 'string' ? house.postcode.trim() : '';
  const sameAddressPostcode = existing &&
    (existing.countryCode === undefined || existing.countryCode === country) &&
    existing.postcode === postal;
  if (sameAddressPostcode || (country === 'CN' && !postal)) return;
  const valid = country === 'MY' ? /^\d{5}$/.test(postal) : /^\d{6}$/.test(postal);
  if (!valid) throw new BadRequestException('Enter a valid postal code for this country.');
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
