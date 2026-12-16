const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Prisma } = require('@prisma/client');
const { WorkerPayoutAccountService, assertWorkerPayoutAccount } =
  require('../dist/mobile/worker-payout-account.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');

test('bank data is encrypted, only its summary is returned, and both accept paths require it', async () => {
  const values = new Map();
  const db = {
    $transaction: async (run) => run(db), $queryRaw: async () => [],
    mobileAccount: { findUnique: async () => ({ ...account, kind: 'worker' }) },
    technician: { findUnique: async () => ({ id: 1, status: 'AVAILABLE' }) },
    managementRecord: { findMany: async () => [] },
    serviceItem: { findMany: async () => [] },
    order: {
      findFirst: async () => ({ id: 1, status: 'PENDING' }),
      findUnique: async () => ({ id: 1, status: 'PROCESSING', technicianId: 1 }),
    },
    mobileContent: {
      findUnique: async ({ where }) => values.get(where.key),
      upsert: async ({ where, create }) => values.set(where.key, create),
    },
  };
  const payout = new WorkerPayoutAccountService(db, {
    get: () => undefined,
    getOrThrow: () => 'test-key',
  });
  const worker = new MobileWorkerService(db);
  worker.grab = async () => [{ id: '1', role: 'tech' }];
  const account = { id: 'worker-1', technicianId: 1 };
  const requiresBank = (error) =>
    error.getStatus() === 409 && error.getResponse().code === 'worker_bank_required';
  await assert.rejects(worker.acceptGrab(account, '1'), requiresBank);
  await assert.rejects(worker.action(account, '1', { action: 'accept' }), requiresBank);
  await assert.rejects(payout.save(account, { bank: 'Example Bank', number: '12' }), { status: 400 });

  const summary = { bank: 'Example Bank', last4: '9876' };
  assert.deepEqual(await payout.save(account, { bank: ' Example Bank ', number: '1234 5678 9876' }), summary);
  assert.deepEqual(await payout.read(account), summary);
  assert.equal(await payout.read({ id: 'worker-2' }), null);
  await assertWorkerPayoutAccount(db, account.id);
  const record = values.get('worker-payout:worker-1').value;
  assert(record.encryptedAccount);
  assert(!JSON.stringify(record).includes('123456789876'));
});

test('a technician can grab an available job without a location report', async () => {
  let orderLocked = false;
  let identityStatus;
  let order = {
    id: 1, orderNo: 'QA-1', serviceName: 'Repair', city: 'QA',
    status: 'PENDING', technicianName: null, technicianId: null, amount: 80,
    createdAt: new Date(), mobileData: {}, taskData: {},
  };
  const technician = { id: 1, role: 'TECHNICIAN', name: 'QA Worker', status: 'AVAILABLE', city: 'QA', skills: [] };
  const db = {
    $transaction: async (run) => run(db),
    $queryRaw: async (parts) => {
      const sql = parts.join('?');
      if (orderLocked && sql.includes('FROM orders')) {
        assert.match(sql, /FOR UPDATE NOWAIT/);
        throw new Prisma.PrismaClientKnownRequestError('row is locked', {
          code: 'P2010', meta: { code: '55P03' }, clientVersion: 'test',
        });
      }
      return [];
    },
    order: {
      findMany: async () => [order],
      findFirst: async () => order,
      findUnique: async () => order,
      update: async ({ data }) => {
        order = { ...order, ...data };
        return { count: 1 };
      },
    },
    serviceItem: { findFirst: async () => null, findMany: async () => [] },
    technician: {
      findUnique: async () => technician,
      findUniqueOrThrow: async () => technician,
      update: async () => technician,
      updateMany: async () => ({ count: 1 }),
    },
    mobileAccount: { findUnique: async () => ({ ...account, kind: 'worker' }) },
    mobileContent: { findUnique: async () => ({
      value: { bank: 'QA Bank', last4: '1234', encryptedAccount: 'record' },
    }) },
    managementRecord: {
      findUnique: async () => null,
      findFirst: async ({ where }) => (await db.managementRecord.findMany({ where, take: 1 }))[0],
      findMany: async ({ where, take }) => {
        if (where.module === 'courses') return [{ id: 'required-course', data: {} }];
        if (where.module !== 'worker-credentials') return [];
        assert.equal(take, 1);
        assert.deepEqual(where.data, { path: ['kind'], equals: 'real-name' });
        assert.deepEqual(where.OR.map((clause) => clause.data.equals), [1, '1']);
        return identityStatus
          ? [{ id: 'identity', data: { kind: 'real-name', technicianId: '1', status: identityStatus } }]
          : [];
      },
    },
  };
  const worker = new MobileWorkerService(db);
  const account = {
    id: 'worker',
    technicianId: 1,
    state: { courses: [{ id: 'required-course', completed: true, examPassed: true }] },
  };
  const [job] = await worker.grab(account);
  assert.equal(job.distanceKm, null);
  const requiresIdentity = (error) =>
    error.getStatus() === 409 && error.getResponse().code === 'worker_realname_required';
  for (const status of [undefined, 'PENDING', 'REJECTED']) {
    identityStatus = status;
    await assert.rejects(worker.acceptGrab(account, '1'), requiresIdentity);
    order.status = 'PROCESSING';
    order.technicianId = 1;
    await assert.rejects(worker.action(account, '1', { action: 'accept' }), requiresIdentity);
    order.status = 'PENDING';
    order.technicianId = null;
  }
  assert.equal(order.status, 'PENDING');
  identityStatus = 'APPROVED';
  orderLocked = true;
  await assert.rejects(worker.acceptGrab(account, '1'), { status: 409 });
  assert.equal(order.status, 'PENDING');
  orderLocked = false;
  const { task } = await worker.acceptGrab(account, '1');
  assert.equal(task.status, 'doing');
  assert.equal(order.technicianId, 1);
});
