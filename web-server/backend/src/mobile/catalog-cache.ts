import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor, type OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { mergeMap } from 'rxjs';

@Injectable()
export class CatalogCache implements OnModuleDestroy, NestInterceptor {
  private readonly logger = new Logger(CatalogCache.name);
  private readonly prefix = 'homfix:catalog:v1:';
  private readonly client?: Redis;
  private readonly loading = new Map<string, Promise<unknown>>();
  private warned = false;

  constructor() {
    if (!process.env.REDIS_URL) return;
    this.client = new Redis(process.env.REDIS_URL, {
      enableOfflineQueue: false, maxRetriesPerRequest: 0, connectTimeout: 1000,
      commandTimeout: 200, retryStrategy: n => Math.min(500 * n, 10000),
    });
    this.client.on('error', () => {
      if (!this.warned) this.logger.warn('Redis unavailable, reading catalog from PostgreSQL');
      this.warned = true;
    });
    this.client.on('ready', () => { this.warned = false; });
  }

  async read<T>(key: string, load: () => Promise<T>): Promise<T> {
    const client = this.client;
    if (client?.status !== 'ready') return load();
    let cacheKey: string;
    try {
      const version = await client.get(this.prefix + 'version');
      cacheKey = this.prefix + (version ?? '0') + ':' + key;
      const cached = await client.get(cacheKey);
      if (cached !== null) return JSON.parse(cached) as T;
    } catch {
      return load();
    }
    const existing = this.loading.get(cacheKey);
    if (existing) return existing as Promise<T>;
    const pending = load().then(async result => {
      const data = JSON.stringify(result);
      if (data && Buffer.byteLength(data) <= 2097152) {
        await client.set(cacheKey, data, 'EX', 30).catch(() => undefined);
      }
      return result;
    }).finally(() => this.loading.delete(cacheKey));
    this.loading.set(cacheKey, pending);
    return pending;
  }

  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest();
    if (!this.client || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ||
        !/^\/api\/(services|app-content|app-categories|business-centers|management)(\/|$)/.test(req.path)) {
      return next.handle();
    }
    return next.handle().pipe(mergeMap(async value => {
      await this.client?.set(this.prefix + 'version', randomUUID()).catch(() => undefined);
      return value;
    }));
  }

  onModuleDestroy() { this.client?.disconnect(); }
}
