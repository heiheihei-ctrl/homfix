const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { png, savedPhoto, serviceLocation } = require('./worker-image-fixture.cjs');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { MobilePersonalService } = require('../dist/mobile/mobile-personal.service');
const { MobileLearningService } = require('../dist/mobile/mobile-learning.service');
const { ManagementService } = require('../dist/management/management.service');
const { OrdersService } = require('../dist/orders/orders.service');
const { scopeBranchWhere } = require('../dist/common/types/authenticated-user');
const { cancellationSettlement } = require('../dist/mobile/mobile-cancellation');
const { storeImages } = require('../dist/mobile/mobile-uploads');

test('repair confirmation waives the visit fee, including historical refund requests', async () => {
  const order = {
    mobileData: { state: 'refund_pending', cancelledAt: '2026-12-16', cancellationFee: 50,
      payments: [{ id: 'first', amount: 43.40, status: 'paid' }] },
    taskData: { status: 'rejected', checkin: { at: '2026-12-16' }, quote: { status: 'confirmed', visitFee: 50 } },
  };
  assert.deepEqual(await cancellationSettlement({}, order), { paid: 43.4, visitFee: 0, visitFeeWaived: true });
  order.taskData.quote.status = 'rejected';
  assert.deepEqual(await cancellationSettlement({}, order), { paid: 43.4, visitFee: 50 });
});

test('uploads reject remote addresses, wrong file signatures and excessive batches', async () => {
  for (const values of [['https://example.org/test.png'], [png.replace('png', 'jpeg')], Array(7).fill(png)]) {
    await assert.rejects(storeImages(values, 'orders'), { status: 400 });
  }
});

test('customer cannot cancel a visit or revive terminal orders by signing or approving additions', async () => {
  const order = { status: 'PROCESSING', orderNo: 'TEST', taskData: { checkin: { at: 'now' } }, mobileData: {} };
  const db = { $transaction: run => run(db), $queryRaw: async () => [],
    order: { findFirst: async () => structuredClone(order) } };
  const service = new MobileOrdersService(db, { settings: async () => ({}) });
  const run = action => service.action({ id: 'customer' }, order.orderNo, { action });
  await assert.rejects(run('cancel'), { status: 409 });
  order.taskData = {};
  for (const state of ['repair_quote', 'repairing', 'repair_acceptance', 'construction', 'acceptance']) {
    order.mobileData.state = state;
    await assert.rejects(run('cancel'), { status: 409 });
  }
  for (const status of ['COMPLETED', 'CANCELLED']) {
    order.status = status;
    order.mobileData = { state: 'pay_first', contractNo: 'contract' };
    await assert.rejects(run('sign_contract'), { status: 409 });
    order.mobileData = { state: 'repairing', additions: [{ status: 'pending' }] };
    await assert.rejects(run('approve_addition'), { status: 409 });
  }
  order.status = 'COMPLETED';
  order.mobileData = { reviewedAt: '2026-12-16' };
  await assert.rejects(service.review({ id: 'customer' }, 'TEST', { rating: 5, review: 'again' }), { status: 409 });
});

test('repair survey requires inspection, a positive labour fee and the right task type', async () => {
  const order = { id: 1, technicianId: 7, status: 'PROCESSING', amount: 100,
    mobileData: { type: 'repair', state: 'repair_dispatched' },
    taskData: { status: 'doing', checkin: { at: 'now' }, verification: {} } };
  const db = { $transaction: run => run(db), $queryRaw: async () => [], order: { findUnique: async () => structuredClone(order) },
    serviceItem: { findMany: async () => [] } };
  const service = new MobileWorkerService(db);
  const run = (action, payload = {}) => service.action({ technicianId: 7 }, '1', { action, payload });
  await assert.rejects(run('survey'), { status: 409 });
  await assert.rejects(run('main-material'), { status: 409 });
  await assert.rejects(run('quote', { laborFee: 100, solution: 'test' }), { status: 409 });
  order.taskData.detection = { result: 'inspection' };
  for (const laborFee of [0, -1, NaN, Infinity, '100']) {
    await assert.rejects(run('quote', { laborFee, solution: 'test' }), { status: 400 });
  }
});

const fix = { latitude: 3.139, longitude: 101.6869, accuracy: 12 };
for (const [scenario, payload, expected] of [
  ['missing location', {}],
  ['null location', { location: null }],
  ['low accuracy', { location: { ...fix, accuracy: 110 } }],
  ['missing accuracy', { location: serviceLocation }],
  ['out-of-range latitude', { location: { ...fix, latitude: 91 } }],
  ['valid distant location', { location: { ...fix, extra: 'discard' } }, fix],
]) test('photo check-in with ' + scenario, async () => {
  for (const destination of [undefined, serviceLocation]) {
    const order = { id: 1, orderNo: 'KL-1', technicianId: 7, status: 'PROCESSING', amount: 100,
      customerId: 'customer', mobileData: { type: 'repair', state: 'repair_dispatched', serviceLocation: destination },
      taskData: { status: 'doing' } };
    let cleared;
    const db = {
      $transaction: run => run(db), $queryRaw: async () => [],
      order: { findUnique: async () => structuredClone(order), update: async ({ data }) => Object.assign(order, data) },
      serviceItem: { findMany: async () => [] },
      managementRecord: { deleteMany: async ({ where }) => { cleared = where; return { count: 1 }; } },
    };
    const service = new MobileWorkerService(db);
    const checkin = (photos = [png]) => service.action({ technicianId: 7 }, '1', {
      action: 'checkin', payload: { ...payload, photos },
    });
    await assert.rejects(checkin([]), { status: 400 });
    assert.equal(cleared, undefined);
    await checkin();
    assert.deepEqual(order.taskData.checkin.location, expected);
    assert.ok(Number.isFinite(Date.parse(order.taskData.checkin.at)));
    assert.equal(order.taskData.checkin.photoCount, 1);
    savedPhoto(order.taskData.photos.before);
    assert.deepEqual(cleared, { id: 'arrival-location-1', module: 'mobile-arrival-location' });
    await assert.rejects(checkin(), { status: 409 });
  }
});

const datasourceUrl = process.env.HOMFIX_LOGIC_TEST_DATABASE_URL;
test('PostgreSQL keeps redemption, credentials, assignments, practical results and branch access consistent', {
  skip: !datasourceUrl,
}, async t => {
  const url = new URL(datasourceUrl);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.equal(url.searchParams.get('schema'), 'logictest');
  const db = new PrismaClient({ datasourceUrl });
  const key = randomUUID().slice(0, 14);
  const customer = await db.mobileAccount.create({ data: {
    phone: key, kind: 'customer', state: { coupons: [{ id: key, status: 'unused', minSpend: 0, value: 10 }] },
  } });
  const workers = [];
  const recordIds = [key, key + '-session', key + '-exam', key + '-risk'];
  t.after(async () => {
    const ids = workers.map(item => item.technicianId);
    await db.managementRecord.deleteMany({ where: { OR: [{ id: { in: recordIds } },
      ...ids.map(id => ({ data: { path: ['technicianId'], equals: id } }))] } });
    await db.order.deleteMany({ where: { orderNo: key } });
    await db.mobileContent.deleteMany({ where: { key: { in: workers.map(item => 'worker-payout:' + item.id) } } });
    await db.mobileAccount.deleteMany({ where: { id: { in: [customer.id, ...workers.map(item => item.id)] } } });
    await db.technician.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });
  const order = await db.order.create({ data: {
    orderNo: key, customerId: customer.id, customerName: 'Buyer', phone: key, serviceName: 'AC', category: 'AIRCON',
    status: 'PROCESSING', city: 'Test', address: 'Test', amount: 100,
    mobileData: { type: 'renovation', state: 'repair_quote', centerId: '2' },
    taskData: { quote: { laborFee: 100, urgentFee: 0, auxFee: 0, status: 'waiting_confirm' } },
  } });
  const catalog = { service: async () => ({}) };
  const personal = new MobilePersonalService(db, catalog);
  const orders = new MobileOrdersService(db, catalog);
  const admin = new OrdersService(db);
  const management = new ManagementService(db);
  const worker = new MobileWorkerService(db);
  const branch = id => scopeBranchWhere({ role: 'branch', city: 'Test', businessCenterId: id });
  assert.equal((await admin.summary(branch(1))).ALL, 0);
  assert.equal((await admin.detail(order.id, branch(2))).orderNo, key);
  await assert.rejects(admin.detail(order.id, branch(1)), { status: 404 });
  await assert.rejects(admin.updateStatus(order.id, { status: 'COMPLETED' }, branch(2)), { status: 400 });
  await Promise.all([
    orders.action(customer, key, { action: 'approve_quote', payload: { couponSelection: key } }),
    ...Array.from({ length: 5 }, (_, i) => personal.recordFootprint(customer, { id: i })),
  ]);
  await Promise.all([
    orders.action(customer, key, { action: 'sign_contract' }),
    personal.handle({ account: customer, method: 'POST', path: ['favorites', '1'], body: {}, query: {} }),
    personal.recordFootprint(customer, { id: 9 }),
  ]);
  const { state } = await db.mobileAccount.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(state.coupons[0].status, 'used');
  assert.equal(state.contracts[0].status, 'signed');
  assert.equal(state.footprints.length, 6);
  assert.deepEqual(state.favorites, ['1']);

  for (const suffix of ['1', '2']) {
    const tech = await db.technician.create({ data: { name: 'Same', phone: key + suffix, city: 'Test', rating: 5, skills: [] } });
    const account = await db.mobileAccount.create({ data: { phone: tech.phone, technicianId: tech.id, kind: 'worker' } });
    workers.push(account);
    await db.mobileContent.create({ data: { key: 'worker-payout:' + account.id,
      value: { bank: 'Test', last4: '1234', encryptedAccount: 'cipher' } } });
  }
  const identity = { name: 'Same', idType: 'passport', idNumber: key, photos: [png] };
  const results = await Promise.allSettled(workers.map(w => worker.submitRealName(w, identity)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.find(r => r.status === 'rejected').reason.status, 409);
  const first = workers[results.findIndex(r => r.status === 'fulfilled')];
  const other = workers.find(w => w !== first);
  await assert.rejects(worker.submitRealName(first, { ...identity, idNumber: key + 'x' }), { status: 409 });
  await worker.submitRealName(other, { ...identity, idNumber: key + '2' });
  const credentials = await management.list('worker-credentials');
  for (const entry of credentials.items.filter(r => workers.some(w => w.technicianId === r.technicianId))) {
    assert.ok(!entry.photos && !entry.idNumberHash && entry.idNumber.startsWith('****'));
    assert.deepEqual((await management.reviewPhotos('worker-credentials', entry.id)).photos, [png]);
    await management.save({ module: 'worker-credentials', id: entry.id, data: { status: 'APPROVED' } });
  }
  await assert.rejects(personal.profile(first, { gender: 'male' }), { status: 400 });
  await db.order.update({ where: { id: order.id }, data: {
    status: 'PENDING', mobileData: { centerId: '2', state: 'repair_pending', serviceLocation }, taskData: {},
  } });
  await db.managementRecord.create({ data: { id: key + '-risk', module: 'blacklist',
    data: { type: 'TECHNICIAN', technicianId: first.technicianId, name: 'Same', status: 'ACTIVE' } } });
  await assert.rejects(admin.assign(order.id, { technicianId: first.technicianId }, branch(2)), { status: 409 });
  await admin.assign(order.id, { technicianId: other.technicianId }, branch(2));
  await db.managementRecord.delete({ where: { id: key + '-risk' } });
  await admin.reassign(order.id, { technicianId: other.technicianId, replacementId: first.technicianId, reason: 'test' }, branch(2), 'manager');
  await worker.action(first, String(order.id), { action: 'accept' });
  const checkin = () => worker.action(first, String(order.id), { action: 'checkin', payload: { photos: [png] } });
  await checkin();
  const checked = await db.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(checked.taskData.checkin.photoCount, 1);
  assert.equal(checked.taskData.checkin.location, undefined);
  await assert.rejects(checkin(), { status: 409 });
  await assert.rejects(orders.cancel(customer, key, {}), { status: 409 });

  await db.managementRecord.createMany({ data: [
    { module: 'courses', id: key, data: { code: key, type: 'elective', skills: ['plumbing'], exam: {
      questions: [{ options: ['a', 'b'], answerIndex: 1 }] } } },
    { module: 'cert-sessions', id: key + '-session', data: { date: '2020-01-01', time: '10:00' } },
    { module: 'cert-applications', id: key + '-exam', data: { name: 'Practical', courseId: key,
      sessionId: key + '-session', examAt: '2020-01-01 10:00', status: 'SCHEDULED', examPhoto: png } },
  ] });
  const learner = await db.mobileAccount.update({ where: { id: first.id }, data: { state: {
    courses: [{ id: key, completed: true }], certApplications: [{ id: key + '-exam', courseId: key }],
  } } });
  const learning = new MobileLearningService(personal, db);
  await learning.handle({ account: learner, path: ['exams', key], method: 'POST', body: { answers: [1] } });
  const skills = async () => (await db.technician.findUniqueOrThrow({ where: { id: first.technicianId } })).skills;
  assert.deepEqual(await skills(), []);
  await management.save({ module: 'cert-applications', id: key + '-exam', data: { name: 'Practical', status: 'PASSED' } });
  assert.deepEqual(await skills(), ['plumbing']);
});
