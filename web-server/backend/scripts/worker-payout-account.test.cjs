const assert = require('node:assert/strict');
const { test } = require('node:test');
const { WorkerPayoutAccountService, assertWorkerPayoutAccount } =
  require('../dist/mobile/worker-payout-account.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');

test('bank data is encrypted, only its summary is returned, and both accept paths require it', async () => {
  const values = new Map();
  const db = {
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
  const account = { id: 'worker-1' };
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

test('both acceptance paths reject missing or stale location even when bank details exist', async () => {
  const row = {
    module: 'worker-dispatch-location',
    updatedAt: new Date(Date.now() - 5 * 60_000),
    data: { latitude: 22.5, longitude: 114 },
  };
  const db = {
    mobileContent: { findUnique: async () => ({
      value: { bank: 'QA Bank', last4: '1234', encryptedAccount: 'record' },
    }) },
    managementRecord: { findUnique: async () => row },
  };
  const service = new MobileWorkerService(db);
  const account = { id: 'worker', technicianId: 1 };
  const needsLocation = (error) => error.getResponse().code === 'worker_location_required';
  await assert.rejects(service.acceptGrab(account, '1'), needsLocation);
  await assert.rejects(service.action(account, '1', { action: 'accept' }), needsLocation);
  const { assertRecentDispatchLocation } = require('../dist/mobile/mobile-dispatch-location');
  row.updatedAt = new Date();
  await assertRecentDispatchLocation(db, account);
});
