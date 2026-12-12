import { BadRequestException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { MobileAccount, Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service';
import { document, json, type Document } from './mobile.utils';

const DEVICE_MODULE = 'android-push-device';
const PENDING_MODULE = 'android-push-pending';
const LEASE_MODULE = 'android-push-leased';
const LEASE_MS = 60_000;
const TICK_MS = 5_000;
const TTL_SECONDS = 86_400;
const REGISTRATION_ID = /^[a-zA-Z0-9_-]{8,128}$/;

export function androidPushConfigured(kind: string) {
  return credentials(kind) !== null;
}

function credentials(kind: string) {
  const prefix = kind === 'worker' ? 'JPUSH_WORKER' : 'JPUSH_USER';
  const key = process.env[prefix + '_APP_KEY']?.trim();
  const secret = process.env[prefix + '_MASTER_SECRET']?.trim();
  if (!key || !secret) return null;
  return {
    auth: Buffer.from(key + ':' + secret).toString('base64'),
    channel: process.env[prefix + '_CHANNEL_ID'] || 'orders',
    vendorOptions: process.env[prefix + '_VENDOR_OPTIONS']?.trim(),
  };
}

export async function enqueueAndroidPush(
  db: Pick<Prisma.TransactionClient, 'managementRecord'>,
  account: Pick<MobileAccount, 'id' | 'kind'>,
  event: { id: string; orderId: string; params: Document },
) {
  if (!credentials(account.kind)) return;
  const taskId = String(event.params.taskId ?? '');
  const target = account.kind === 'worker' ? taskId : event.orderId;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(target)) return;
  await db.managementRecord.create({
    data: { id: 'android-notice-' + event.id, module: PENDING_MODULE, data: {
      accountId: account.id, target, attempts: 0, availableAt: new Date().toISOString(),
    } },
  });
}

@Injectable()
export class MobileAndroidPush implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(MobileAndroidPush.name);

  constructor(private readonly prisma: PrismaService) {}

  async device(account: MobileAccount, body: Document, remove = false) {
    const registrationId = typeof body.registrationId === 'string' ? body.registrationId : '';
    if (!REGISTRATION_ID.test(registrationId)) throw new BadRequestException('Invalid push registration.');
    const hash = createHash('sha256').update(account.kind + ':' + registrationId).digest('hex');
    const id = 'android-device-' + hash;
    if (remove) {
      await this.prisma.managementRecord.deleteMany({
        where: { id, module: DEVICE_MODULE, data: { path: ['accountId'], equals: account.id } },
      });
    } else {
      const data = { registrationId, accountId: account.id };
      await this.prisma.managementRecord.upsert({
        where: { id }, create: { id, module: DEVICE_MODULE, data }, update: { data },
      });
    }
    return { success: true };
  }

  onModuleInit() {
    if (!credentials('customer') && !credentials('worker')) return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const records = await this.prisma.managementRecord.findMany({
        where: { OR: [
          { module: PENDING_MODULE, data: { path: ['availableAt'], lte: now.toISOString() } },
          { module: LEASE_MODULE, updatedAt: { lt: new Date(now.getTime() - LEASE_MS) } },
        ] },
        orderBy: { createdAt: 'asc' },
        take: 12,
      });
      for (const record of records) {
        const claimed = await this.prisma.managementRecord.updateMany({
          where: { id: record.id, module: record.module, updatedAt: record.updatedAt },
          data: { module: LEASE_MODULE },
        });
        if (!claimed.count) continue;
        await this.deliver(record.id, document(record.data), record.createdAt);
      }
    } catch {
      this.logger.warn('Unable to process queued Android notifications.');
    } finally {
      this.running = false;
    }
  }

  private async deliver(id: string, data: Document, createdAt: Date) {
    try {
      if (Date.now() - createdAt.getTime() < TTL_SECONDS * 1000) await this.send(id, data);
      await this.prisma.managementRecord.delete({ where: { id } });
    } catch {
      const attempts = Number(data.attempts ?? 0) + 1;
      if (attempts >= 6) {
        await this.prisma.managementRecord.delete({ where: { id } });
        this.logger.warn('Android notification exhausted delivery retries.');
        return;
      }
      const availableAt = new Date(Date.now() + 30_000 * 2 ** (attempts - 1)).toISOString();
      await this.prisma.managementRecord.update({
        where: { id }, data: { module: PENDING_MODULE, data: json({ ...data, attempts, availableAt }) },
      });
    }
  }

  private async send(id: string, data: Document) {
    const accountId = String(data.accountId ?? '');
    const account = await this.prisma.mobileAccount.findUnique({
      where: { id: accountId }, select: { kind: true, blocked: true },
    });
    if (!account || account.blocked) return;
    const config = credentials(account.kind);
    if (!config) throw new Error('Android push is not configured.');
    const devices = await this.prisma.managementRecord.findMany({
      where: { module: DEVICE_MODULE, data: { path: ['accountId'], equals: accountId } },
      orderBy: { updatedAt: 'desc' }, take: 20,
    });
    const registrationIds = devices.map(({ data }) => String(document(data).registrationId ?? ''))
      .filter((value) => REGISTRATION_ID.test(value));
    if (!registrationIds.length) return;

    const worker = account.kind === 'worker';
    const target = String(data.target ?? '');
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(target)) return;
    const path = worker ? 'task' : 'order';
    const scheme = worker ? 'serviceapp' : 'homfixuser';
    const application = worker ? 'com.homfix.service' : 'com.homfix.user';
    const response = await fetch('https://api.jpush.cn/v3/push', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + config.auth, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        platform: ['android'],
        audience: { registration_id: registrationIds },
        notification: { android: {
          title: worker ? '新派单' : '订单动态',
          alert: worker ? '你有新的任务，点击查看详情。' : '你的订单有新进展，点击查看详情。',
          channel_id: config.channel,
          intent: {
            url: `intent:///${path}/${target}#Intent;scheme=${scheme};action=android.intent.action.VIEW;component=${application}/.MainActivity;end`,
          },
          extras: { target, notificationId: id },
        } },
        options: {
          time_to_live: TTL_SECONDS,
          ...(config.vendorOptions && { third_party_channel: document(JSON.parse(config.vendorOptions)) }),
        },
      }),
    });
    if (!response.ok) throw new Error('Android push provider rejected the request.');
  }
}
