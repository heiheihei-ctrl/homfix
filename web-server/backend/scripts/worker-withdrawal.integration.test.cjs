const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { FinanceService } = require('../dist/finance/finance.service');
const { WithdrawalReviewService } = require('../dist/management/withdrawal-review.service');

// Opt in with a migrated, isolated PostgreSQL test schema, e.g. ?schema=financetest.
const datasourceUrl = process.env.FINANCE_TEST_DATABASE_URL;
test('PostgreSQL serializes ten withdrawals and a competing manual settlement', {
  skip: !datasourceUrl,
}, async t => {
  const url = new URL(datasourceUrl);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.match(url.searchParams.get('schema') ?? '', /^[a-z_]*test[a-z_]*$/i);
  const db = new PrismaClient({ datasourceUrl });
  t.after(() => db.$disconnect());
  const worker = new MobileWorkerService(db);
  const finance = new FinanceService(db);
  const review = new WithdrawalReviewService(db);
  const actor = { id: 7, username: 'finance' };
  const key = randomUUID().slice(0, 16);
  const technician = await db.technician.create({
    data: { name: 'Example', phone: key, city: 'Test', rating: 5, skills: [] },
  });
  const technicianId = technician.id;
  const account = await db.mobileAccount.create({
    data: { kind: 'worker', phone: key, technicianId, state: { courses: ['preserved'] } },
  });
  const bankKey = 'worker-payout:' + account.id;
  const where = { module: 'withdrawals', data: { path: ['technicianId'], equals: technicianId } };
  try {
    await db.mobileContent.create({
      data: { key: bankKey, value: { bank: 'Example', last4: '1234', encryptedAccount: 'ciphertext' } },
    });
    await db.order.create({ data: {
      orderNo: key, customerName: 'Test', phone: key, serviceName: 'Repair', category: 'AIRCON',
      city: 'Test', address: 'Test', technicianId, status: 'COMPLETED', amount: 1200,
      mobileData: { serviceSplit: { orderTotal: 1200, technicianAmount: 1000, platformAmount: 200 } },
    } });
    await db.payment.create({ data: {
      orderNo: key, receiptNo: key, customerName: 'Test', method: 'CASH', paidAt: new Date(), amount: 1200,
    } });
    const withdraw = () => worker.withdraw({ ...account, state: {} }, { amount: 1000 });
    const attempts = await Promise.allSettled(Array.from({ length: 10 }, withdraw));
    const errors = attempts.filter(item => item.status === 'rejected').map(item => item.reason);
    assert.deepEqual(errors.map(error => error.status), Array(9).fill(400));
    assert.ok(errors.every(error => /exceeds the available balance/.test(error.message)));
    const rows = await db.managementRecord.findMany({ where });
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].data.allocations, [{ orderNo: key, amount: 1000 }]);
    assert.deepEqual((await db.mobileAccount.findUnique({ where: { id: account.id } })).state, account.state);
    const settlement = async () => (await finance.settlements()).find(row => row.technicianId === technicianId);
    assert.equal((await settlement()).payable, 0);
    await review.review(rows[0].id, { status: 'REJECTED' }, actor);
    assert.equal((await settlement()).payable, 1000);
    const race = await Promise.allSettled([withdraw(), finance.settleTechnician(technicianId, actor, 1000)]);
    assert.equal(race.filter(item => item.status === 'fulfilled').length, 1);
    if (race[0].status === 'fulfilled') {
      assert.equal(race[1].reason.status, 409);
      await review.review(race[0].value.id, { status: 'PAID' }, actor);
    } else {
      assert.equal(race[0].reason.status, 400);
    }
    assert.equal((await settlement()).payable, 0);
    assert.equal((await worker.earnings(account)).withdrawable, 0);
    assert.equal((await worker.earnings(account)).settled, 1000);
  } finally {
    await db.managementRecord.deleteMany({ where });
    await db.technicianSettlement.deleteMany({ where: { orderNo: key } });
    await db.payment.deleteMany({ where: { orderNo: key } });
    await db.order.deleteMany({ where: { orderNo: key } });
    await db.mobileContent.deleteMany({ where: { key: bankKey } });
    await db.mobileAccount.deleteMany({ where: { id: account.id } });
    await db.technician.deleteMany({ where: { id: technicianId } });
  }
});
