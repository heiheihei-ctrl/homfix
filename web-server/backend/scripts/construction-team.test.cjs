const assert = require('node:assert/strict');
const { test } = require('node:test');
const { OrdersService } = require('../dist/orders/orders.service');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');

test('construction additions list active services and materials across skill sets', async () => {
  const order = {
    id: 42, technicianId: 101, status: 'PROCESSING',
    mobileData: {
      type: 'renovation', state: 'construction', materialConfirmed: true,
      contractSigned: true, designConfirmed: true,
    },
    taskData: { phase: 'construction', status: 'doing' },
  };
  const prisma = {
    $transaction: async (action) => action(prisma),
    order: { findUnique: async () => order },
    serviceItem: {
      findMany: async ({ where }) => {
        assert.deepEqual(where, { enabled: true });
        return [{ id: 7, name: 'Electrical work', code: 'ELEC', basePrice: 40 }];
      },
    },
    managementRecord: {
      findUnique: async () => ({}),
      findMany: async ({ where }) => where.module === 'materials' ? [
        { id: 'pipe', data: { name: 'Pipe', status: 'enabled', skills: ['Plumbing'], salePrice: 14 } },
        { id: 'wire', data: { name: 'Wire', status: 'enabled', skills: ['Electrical'], salePrice: 8 } },
        { id: 'disabled', data: { name: 'Disabled', status: 'disabled', salePrice: 1 } },
      ] : [],
    },
  };
  const worker = new MobileWorkerService(prisma);
  assert.deepEqual((await worker.additionCatalog({ technicianId: 101 }, '42', 'service')).map((item) => item.id), ['7']);
  assert.deepEqual((await worker.additionCatalog({ technicianId: 101 }, '42', 'material')).map((item) => item.id), ['pipe', 'wire']);
  await assert.rejects(worker.additionCatalog({ technicianId: 102 }, '42', 'material'), { status: 404 });
});

test('dispatches independent construction tasks and opens acceptance only after the last completion', async () => {
  const date = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  let order = {
    id: 41, orderNo: 'RENOVATION-41', customerId: 'customer', customerName: 'Customer',
    city: 'Shenzhen', serviceName: 'Renovation', amount: 100, status: 'PENDING',
    mobileData: {
      type: 'renovation', state: 'construction', serviceId: 7,
      contractSigned: true, designConfirmed: true, materialConfirmed: true,
      paymentPlan: [{ name: '首付款', percent: 20 }, { name: '二期材料付款', percent: 30 }, { name: '尾款', percent: 50 }],
      payments: [{ id: 'first', status: 'paid', amount: 20 }, { id: 'material', status: 'paid', amount: 30 },
        { id: 'final', status: 'scheduled', amount: 50 }],
    },
    taskData: { phase: 'design', status: 'waiting_confirm', repairDays: 1, surveyArchive: { phase: 'survey' } },
  };
  const ids = [101, 102, 103];
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    order: {
      findUnique: async () => structuredClone(order),
      findUniqueOrThrow: async () => structuredClone(order),
      findFirst: async () => structuredClone(order),
      findMany: async () => [structuredClone(order)],
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    technician: {
      findMany: async ({ where }) => where.id.in.filter((id) => ids.includes(id))
        .map((id) => ({ id, name: 'Worker ' + id, skills: [] })),
      update: async () => undefined,
    },
    serviceItem: { findUnique: async () => ({ mobileData: {} }), findMany: async () => [] },
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
    mobileAccount: { findUnique: async () => null },
  };
  const admin = new OrdersService(prisma);
  const workers = new MobileWorkerService(prisma);
  const customer = new MobileOrdersService(prisma, { settings: async () => ({}), warranty: async () => ({}) });
  const account = { id: 'customer' };
  await assert.rejects(customer.action(account, order.orderNo, { action: 'accept_work' }), { status: 400 });
  await assert.rejects(admin.assign(41, { technicianIds: [101, 999] }), { status: 400 });
  assert.equal(order.status, 'PENDING');
  assert.equal((await admin.detail(41)).canDispatchConstruction, true);
  order.mobileData.payments[1].status = 'pending';
  assert.equal((await admin.detail(41)).canDispatchConstruction, false);
  await assert.rejects(admin.assign(41, { technicianIds: [101, 102] }), { status: 400 });
  order.mobileData.payments[1].status = 'paid';
  await admin.assign(41, { technicianIds: [101, 102] });
  assert.equal(order.taskData.phase, 'construction');
  assert.equal(order.taskData.surveyArchive.phase, 'survey');
  await admin.assign(41, { technicianIds: [101] });
  assert.equal(Object.keys(order.taskData.constructionAssignments).length, 2);
  assert.equal((await workers.taskDetail({ technicianId: 102 }, '41')).kind, 'construction');
  await assert.rejects(workers.taskDetail({ technicianId: 999 }, '41'), { status: 404 });
  await assert.rejects(admin.updateStatus(41, { status: 'COMPLETED' }), { status: 400 });

  for (const id of [101, 102]) {
    Object.assign(order.taskData.constructionAssignments[id], { status: 'doing', checkin: { at: new Date().toISOString() } });
    await workers.action({ technicianId: id }, '41', {
      action: 'log',
      payload: { description: 'Work by ' + id, photos: ['/before.jpg'], afterPhotos: ['/after.jpg'] },
    });
  }
  assert.equal(order.taskData.repairLogs.length, 2);
  assert.equal(order.taskData.repairLogs[0].date, date);
  const complete = { action: 'complete', payload: { photos: ['/after.jpg'], oldPartPhotos: ['/part.jpg'] } };
  for (const id of [101, 102]) {
    await workers.action({ technicianId: id }, '41', {
      action: 'addition',
      payload: { kind: 'material', name: 'Extra ' + id, reason: 'Required', amount: 4 },
    });
  }
  assert.equal(order.mobileData.additions.length, 2);
  await assert.rejects(workers.action({ technicianId: 101 }, '41', complete), { status: 409 });
  order.mobileData.additions.forEach((item) => { item.status = 'rejected'; });
  await workers.action({ technicianId: 101 }, '41', complete);
  assert.equal(order.mobileData.state, 'construction');
  assert.equal(order.mobileData.payments[2].status, 'scheduled');
  assert.equal((await workers.taskDetail({ technicianId: 102 }, '41')).status, 'doing');
  await assert.rejects(customer.action(account, order.orderNo, { action: 'accept_work' }), { status: 400 });
  await workers.action({ technicianId: 102 }, '41', complete);
  assert.equal(order.mobileData.state, 'acceptance');
  assert.equal(order.taskData.status, 'waiting_confirm');
  assert.equal(order.mobileData.payments[2].status, 'pending');
  await assert.rejects(admin.assign(41, { technicianIds: [103] }), { status: 400 });
  await assert.rejects(workers.action({ technicianId: 102 }, '41', complete), { status: 409 });
});
