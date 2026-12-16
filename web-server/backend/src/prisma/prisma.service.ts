import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

// Keep DATABASE_URL direct for Prisma CLI migrations and maintenance scripts.
export function runtimeDatabaseUrl(env: NodeJS.ProcessEnv) {
  if (!env.PGBOUNCER_HOST) return env.DATABASE_URL;
  const url = new URL(env.DATABASE_URL ?? '');
  url.hostname = env.PGBOUNCER_HOST;
  url.port = env.PGBOUNCER_PORT || '6432';
  if (url.hostname !== env.PGBOUNCER_HOST || url.port !== (env.PGBOUNCER_PORT || '6432')) {
    throw new Error('Invalid PgBouncer endpoint');
  }
  // This hop stays inside the private Compose network. PgBouncer handles RDS TLS.
  if ((url.searchParams.get('schema') ?? 'public') !== 'public') {
    throw new Error('Homfix transaction pooling requires the public schema');
  }
  url.searchParams.delete('schema');
  url.searchParams.set('sslmode', 'disable');
  url.searchParams.set('connection_limit', env.PRISMA_POOL_SIZE || '20');
  url.searchParams.set('pool_timeout', '15');
  return url.toString();
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({ datasourceUrl: runtimeDatabaseUrl(process.env) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('数据库连接成功');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
