// Integration check against the isolated local Compose fixture only.
const assert = require('node:assert/strict');
const { firstValueFrom, of } = require('rxjs');
const { randomUUID } = require('node:crypto');
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://postgres:hf_local_check@127.0.0.1:35439/homfix?schema=public',
  PGBOUNCER_HOST: '127.0.0.1', PGBOUNCER_PORT: '36439', PRISMA_POOL_SIZE: '20',
  REDIS_URL: 'redis://127.0.0.1:36379',
});
const { PrismaService, runtimeDatabaseUrl } = require('../dist/prisma/prisma.service');
const { CatalogCache } = require('../dist/mobile/catalog-cache');

async function check() {
  assert.equal(new URL(runtimeDatabaseUrl(process.env)).port, '36439');
  const clients = Array.from({ length: 3 }, () => new PrismaService());
  const cache = new CatalogCache();
  try {
    await Promise.all(clients.map(client => client.$connect()));
    const pids = await Promise.all(Array.from({ length: 60 }, (_, i) =>
      clients[i % 3].$transaction(async tx => {
        const [start] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid, ${i}::int AS i FROM pg_sleep(0.04)`;
        const [end] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
        assert.equal(start.pid, end.pid);
        assert.equal(start.i, i);
        return end.pid;
      }, { maxWait: 10000 })
    ));
    assert.ok(new Set(pids).size <= 20);
    console.log('60 transactions, server connections:', new Set(pids).size);
    await assert.rejects(clients[0].$transaction(async tx => {
      await tx.$executeRawUnsafe('CREATE TEMP TABLE rollback_test (i int) ON COMMIT DROP');
      throw new Error('rollback');
    }), /rollback/);
    await clients[0].$queryRaw`SELECT 1`;
    const key = randomUUID();
    let reads = 0;
    const read = () => cache.read(key, async () => ++reads);
    assert.equal(await read(), 1);
    assert.equal(await read(), 1);
    const context = { switchToHttp: () => ({ getRequest: () => ({ method: 'PATCH', path: '/api/services/1' }) }) };
    await firstValueFrom(cache.intercept(context, { handle: () => of(true) }));
    assert.equal(await read(), 2);
    const coldKey = randomUUID();
    let loads = 0;
    const responses = await Promise.all(Array.from({ length: 20 }, () =>
      cache.read(coldKey, async () => {
        ++loads;
        await new Promise(resolve => setTimeout(resolve, 50));
        return 'loaded';
      })
    ));
    assert.equal(loads, 1);
    assert.ok(responses.every(value => value === 'loaded'));
    cache.onModuleDestroy();
    assert.equal(await read(), 3);
    console.log('Rollback, Redis hit, invalidation and offline fallback OK');
  } finally {
    cache.onModuleDestroy();
    await Promise.all(clients.map(client => client.$disconnect()));
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
