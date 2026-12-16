import { ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { isLocalOtpMode } from './security-config';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function keyFor(scope: string, ...ids: string[]) {
  return createHash('sha256').update(JSON.stringify([scope, ...ids])).digest('hex');
}

function tooManyRequests(): never {
  throw new HttpException({ code: 'rate_limited', message: 'Too many requests. Please try again later.' },
    HttpStatus.TOO_MANY_REQUESTS);
}

@Injectable()
export class RateLimitService {
  constructor(private readonly prisma: PrismaService) {}

  // Atomic per-key reservations across API replicas, using the same database as OTP challenges.
  private async reserve(key: string, ttl: number, limit: number, backoff = false) {
    const now = new Date();
    const expires = new Date(now.getTime() + ttl);
    const rows = await this.prisma.$executeRaw`
      INSERT INTO rate_limit_counters AS r (key, count, "expiresAt")
      VALUES (${key}, 1, ${expires})
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN r."expiresAt" <= ${now} THEN 1 ELSE r.count + 1 END,
        "expiresAt" = CASE WHEN r."expiresAt" <= ${now} OR ${backoff}
          THEN EXCLUDED."expiresAt" ELSE r."expiresAt" END,
        "blockedUntil" = CASE WHEN ${backoff} AND r."expiresAt" > ${now} AND r.count >= 4
          THEN ${now}::timestamp + INTERVAL '15 seconds' * power(2, least(r.count - 4, 5))
          ELSE NULL END
      WHERE r."expiresAt" <= ${now}
        OR (r.count < ${limit} AND (r."blockedUntil" IS NULL OR r."blockedUntil" <= ${now}))
    `;
    if (!rows) tooManyRequests();
    if (Math.random() < 0.01) {
      await this.prisma.rateLimitCounter.deleteMany({ where: { expiresAt: { lte: now } } });
    }
  }

  async login<T>(ip: string | undefined, account: string, run: () => Promise<T>): Promise<T> {
    const address = ip ?? 'unknown';
    const normalized = account.trim().toLowerCase();
    await this.reserve(keyFor('login-ip', address), MINUTE, 60);
    await this.reserve(keyFor('login-account', normalized), 15 * MINUTE, 40);
    // Reserve before bcrypt to prevent parallel attempts bypassing the failure counter.
    const key = keyFor('login-failures', normalized, address);
    await this.reserve(key, 15 * MINUTE, 20, true);
    const result = await run();
    await this.prisma.rateLimitCounter.deleteMany({ where: { key } });
    return result;
  }

  async otp(request: Request, target?: string) {
    const ip = request.ip ?? 'unknown';
    if (isLocalOtpMode() && (!['localhost', '127.0.0.1', '[::1]'].includes(request.hostname) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip))) {
      throw new ForbiddenException('Demo codes are restricted to localhost.');
    }
    const device = request.get('X-Device-Id')?.trim().slice(0, 128) || ip;
    await this.reserve(keyFor('otp-ip-minute', ip), MINUTE, 10);
    await this.reserve(keyFor('otp-ip-day', ip), DAY, 100);
    await this.reserve(keyFor('otp-device', device), DAY, 20);
    if (target) await this.reserve(keyFor('otp-target', target), DAY, 10);
  }

  async diagnosis(accountId: string, service: 'ai' | 'asr') {
    await this.reserve(keyFor(service + '-minute', accountId), MINUTE, 10);
    await this.reserve(keyFor(service + '-day', accountId), DAY, 100);
  }
}
