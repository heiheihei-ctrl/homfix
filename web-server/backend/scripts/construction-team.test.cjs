const assert = require('node:assert/strict');
const { test } = require('node:test');
const { png, savedPhoto, location, serviceLocation } = require('./worker-image-fixture.cjs');

const { OrdersService } = require('../dist/orders/orders.service');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');

test('one-day repair requires final photos but no daily record, unlike multi-day repair', async () => {
  let order = {
    id: 89, orderNo: 'HF-89', technicianId: 21, status: 'PROCESSING',
    mobileData: { type: 'repair', state: 'repairing' },
    taskData: {
      status: 'doing', phase: 'construction', checkin: { at: new Date().toISOString() },
      quote: { status: 'confirmed' }, repairDays: 2, repairLogs: [],
    },
  };
  const prisma = {
    $transaction: async (run) => run(prisma), $queryRaw: async () => [],
    order: {
      findUnique: async () => structuredClone(order),
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    serviceItem: { findFirst: async () => null, findMany: async () => [] },
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
  };
  const service = new MobileWorkerService(prisma);
  const complete = (photos) => service.action({ technicianId: 21 }, '89', {
    action: 'complete', payload: { photos },
  });
  await assert.rejects(complete([png]), /请补齐计划施工天数/);
  order.taskData.repairDays = 1;
  await assert.rejects(complete([]), /After photos are required/);
  await assert.rejects(complete(['/done.jpg']), { status: 400 });
  await complete([png]);
  assert.equal(order.mobileData.state, 'repair_acceptance');
  assert.equal(order.taskData.status, 'waiting_confirm');
  assert.deepEqual(order.taskData.repairLogs, []);
  savedPhoto(order.mobileData.photoWall.after);
});

test('rejected repair with stale completion can upload new before/after photos and resubmit once', async () => {
  let order = {
    id: 88, orderNo: 'HF-88', technicianId: 21, status: 'COMPLETED',
    mobileData: {
      type: 'repair', state: 'completed',
      payments: [{ id: 'final', status: 'scheduled', amount: 80 }],
      acceptanceRejections: [{ reason: 'Leak', submittedAt: '2026-12-12T16:00:00Z', photos: ['/issue.jpg'] }],
    },
    taskData: {
      status: 'done', phase: 'construction', checkin: { at: '2026-12-12T12:00:00Z' },
      quote: { status: 'confirmed' }, completedAt: '2026-12-12T15:00:00Z',
      repairLogs: [{ description: 'original' }],
    },
  };
  const prisma = {
    $transaction: async (run) => run(prisma), $queryRaw: async () => [],
    order: {
      findUnique: async () => structuredClone(order),
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    serviceItem: { findFirst: async () => null, findMany: async () => [] },
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
  };
  const service = new MobileWorkerService(prisma);
  const account = { technicianId: 21 };
  const upload = { action: 'log', payload: { description: 'Fixed', photos: [png], afterPhotos: [png] } };
  order.mobileData.payments[0].status = 'paid';
  await assert.rejects(service.action(account, '88', upload), { status: 409 });
  order.mobileData.payments[0].status = 'scheduled';
  const task = await service.taskDetail(account, '88');
  assert.equal(task.status, 'doing');
  assert.equal(task.orderState, 'rectification');
  assert.equal(task.constructionWork, true);
  assert.deepEqual(task.repairLogs, []);
  const logged = await service.action(account, '88', upload);
  assert.equal(order.status, 'PROCESSING');
  assert.equal(order.taskData.previousAcceptanceWork[0].repairLogs[0].description, 'original');
  assert.notEqual(savedPhoto(logged.repairLogs[0].beforePhotos), savedPhoto(logged.repairLogs[0].afterPhotos));
  const result = await service.action(account, '88', { action: 'complete', payload: { photos: [png] } });
  assert.equal(result.orderState, 'repair_acceptance');
  assert.equal(result.status, 'waiting_confirm');
  await assert.rejects(service.action(account, '88', upload), { status: 409 });
});

test('confirmed design stays in designer history through dispatch and construction', async () => {
  const worker = { technicianId: 103 };
  const order = {
    id: 66, orderNo: 'DESIGN-66', status: 'PROCESSING', technicianId: 103,
    mobileData: { type: 'renovation', state: 'design_confirm', designFiles: ['/plan.jpg'],
      reviewDesigner: { id: 103, name: 'Designer' } },
    taskData: { phase: 'design', status: 'waiting_confirm' },
  };
  const service = new MobileWorkerService({
    order: {
      findMany: async ({ where }) => {
        assert.ok(where.OR.some((q) => q.mobileData?.path.join('.') === 'reviewDesigner.id' && q.mobileData.equals === 103));
        return [order];
      },
      findUnique: async () => order,
    },
    serviceItem: { findMany: async () => [] },
  });
  const listed = async (status) => (await service.list(worker, status, 'designer')).items;
  assert.equal((await listed('done')).length, 0);
  order.mobileData.designConfirmed = true;
  order.mobileData.logs = [{ id: 'confirmed', text: { en: 'confirm_design' }, time: '2026-12-14T17:25:00+08:00' }];
  order.mobileData.logs.push({ id: 'material', text: { en: 'confirm_material' }, time: '2026-12-14T17:27:00+08:00' });
  order.mobileData.payments = [
    { id: 'first', amount: 80, status: 'paid', paidAt: '2026-12-14T17:26:00+08:00' },
    { id: 'material', amount: 20, status: 'paid', paidAt: '2026-12-14T17:28:00+08:00' },
    { id: 'final', amount: 120, status: 'scheduled' },
  ];
  order.mobileData.state = 'pay_first';
  assert.deepEqual((await listed()).map(t => t.status), ['done']);
  order.technicianId = null;
  order.status = 'PENDING';
  order.mobileData.state = 'construction';
  order.taskData = { phase: 'construction', status: 'todo', designArchive: { logs: [{ id: 'upload' }] } };
  assert.deepEqual((await listed()).map(t => t.id), ['design-66']);
  order.technicianId = 104;
  order.status = 'PROCESSING';
  order.mobileData.state = 'rectification';
  order.mobileData.acceptanceRejections = [{ reason: 'construction issue' }];
  assert.deepEqual((await listed('done')).map(t => t.id), ['design-66']);
  const detail = await service.taskDetail(worker, 'design-66');
  assert.equal(detail.kind, 'design');
  assert.equal(detail.orderState, 'completed');
  assert.deepEqual(detail.designFiles, ['/plan.jpg']);
  assert.deepEqual(detail.logs.map(log => log.id), ['upload', 'confirmed']);
  assert.deepEqual(detail.payments.map(payment => payment.id), ['first']);
  assert.equal(detail.acceptanceIssue, undefined);
  await assert.rejects(service.taskDetail({ technicianId: 104 }, 'design-66'), { status: 404 });
});

test('the survey technician keeps read-only access after the order moves to design', async () => {
  const order = {
    id: 46, orderNo: 'QA-46', technicianId: 102, status: 'PROCESSING',
    mobileData: { type: 'renovation', state: 'design_confirm' },
    taskData: {
      phase: 'design', status: 'doing',
      surveyArchive: {
        assigneeId: 101, technicianName: 'Survey worker', surveyReportSubmitted: true,
        worksheet: { no: 'WO-46', status: 'open' },
        checkin: { at: '2026-12-10T09:00:00.000Z' },
        logs: [{ id: 'checkin', at: '2026-12-10T09:00:00.000Z', text: { en: 'checkin' } }],
      },
    },
  };
  const worker = new MobileWorkerService({
    order: { findMany: async () => [order], findUnique: async () => order },
    serviceItem: { findFirst: async () => null, findMany: async () => [] },
  });
  const account = { technicianId: 101 };
  const [listed] = (await worker.list(account, 'done', 'tech')).items;
  assert.equal(listed.id, 'survey-46');
  const detail = await worker.taskDetail(account, listed.id);
  assert.equal(detail.status, 'done');
  assert.equal(detail.orderState, 'design_confirm');
  assert.deepEqual(detail.logs, order.taskData.surveyArchive.logs);
  await assert.rejects(worker.taskDetail({ technicianId: 103 }, listed.id), { status: 404 });
  await assert.rejects(worker.task(account, '46'), { status: 404 });
  assert.equal((await worker.taskDetail({ technicianId: 102 }, '46')).kind, 'design');
  order.technicianId = 101;
  Object.assign(order.mobileData, { state: 'construction', contractSigned: true, designConfirmed: true });
  order.taskData.phase = 'construction';
  const tasks = (await worker.list(account, undefined, 'tech')).items;
  assert.deepEqual(tasks.map(({ id, status }) => [id, status]), [['46', 'doing'], ['survey-46', 'done']]);
  assert.equal((await worker.taskDetail(account, 'survey-46')).worksheet.status, 'completed');
  assert.equal((await worker.taskDetail(account, '46')).constructionWork, true);
});

test('worker profiles expose only the identities assigned in personnel management', async () => {
  for (const [role, expected] of [
    ['TECHNICIAN', ['tech']],
    ['DESIGNER', ['designer']],
    ['BOTH', ['tech', 'designer']],
  ]) {
    const worker = new MobileWorkerService({
      technician: { findUnique: async () => ({ role }) },
      order: { findMany: async () => [] },
      managementRecord: { findUnique: async () => null },
    });
    const profile = await worker.profile({
      id: 'worker', technicianId: 101, profile: { roles: ['tech', 'designer'] },
    });
    assert.deepEqual(profile.roles, expected);
    assert.equal(profile.role, expected[0]);
  }
});

test('customer sees only technician skills matching the ordered service', async () => {
  const service = { skills: ['plumbing', 'painting'] };
  const customer = new MobileOrdersService({
    order: { findMany: async () => [] },
    technician: { findUnique: async () => ({ id: 101, skills: ['Plumbing', 'Electrical'] }) },
    serviceItem: { findUnique: async () => ({ mobileData: service }) },
  });
  const order = { technicianId: 101, mobileData: { serviceId: 7 } };
  const [person] = await customer.teamProfiles(order);
  assert.equal(person.skills.length, 1);
  assert.match(JSON.stringify(person.skills), /Plumbing/);
  service.skills = [];
  assert.deepEqual((await customer.teamProfiles(order))[0].skills, []);
});

test('a technician can see cancelled task details and management events from their own history', async () => {
  const oldPhoto = '/previous-worker.jpg';
  const adminAt = '2026-12-10T09:00:00.000Z';
  const order = {
    id: 45, orderNo: 'QA-45', status: 'PROCESSING', technicianId: 102,
    serviceName: 'Pipe repair', customerName: 'QA Customer', address: 'QA Road',
    phone: '0123456789', amount: 120, scheduledAt: new Date(adminAt),
    taskData: { status: 'doing', photos: { before: ['/current-worker.jpg'] } },
    mobileData: {
      state: 'repairing',
      logs: [{ id: 'dispatch', time: adminAt, text: { zh: '派发勘测任务给 QA Worker' } }],
      rejectedTechnicians: {
        101: { status: 'rejected', kind: 'repair', task: { photos: { before: [oldPhoto] } } },
      },
    },
  };
  const worker = new MobileWorkerService({
    order: { findMany: async () => [order], findUnique: async () => order },
    serviceItem: { findMany: async () => [] },
  });
  const account = { technicianId: 101 };
  const [listed] = (await worker.list(account, 'cancelled', 'tech')).items;
  assert.equal(listed.status, 'cancelled');
  assert.equal(listed.address, 'QA Road****');
  assert.equal(listed.amount, order.amount);
  const detail = await worker.taskDetail(account, listed.id);
  assert.equal(detail.customerName, 'Q***');
  assert.equal(detail.phone, '012****6789');
  assert.deepEqual(detail.photos.before, [oldPhoto]);
  assert.equal(detail.logs[0].at, adminAt);
  assert.equal(detail.logs[0].source, 'management');
  await assert.rejects(worker.taskDetail({ technicianId: 103 }, listed.id), { status: 404 });
});

test('cancelled assigned jobs remain visible to their technician as read-only tasks', async () => {
  const order = {
    id: 44, orderNo: 'QA-44', technicianId: 101, status: 'CANCELLED',
    mobileData: {
      type: 'repair', state: 'cancelled',
      logs: [
        { id: 'payment', time: '2026-12-12T07:37:00.000Z', text: { en: 'Payment received' } },
        { id: 'decline', time: '2026-12-12T07:36:00.000Z', text: { en: 'decline_repair' } },
      ],
    },
    taskData: { status: 'rejected' },
  };
  const prisma = {
    order: {
      findMany: async ({ where }) => {
        assert.equal(where.OR[0].status, undefined);
        return [order, { ...order, id: 45, technicianId: 102 }];
      },
      findUnique: async () => order,
    },
    serviceItem: { findFirst: async () => null, findMany: async () => [] },
  };
  const worker = new MobileWorkerService(prisma);
  const account = { technicianId: 101 };
  const result = await worker.list(account, 'cancelled', 'tech');
  assert.deepEqual(result.items.map(({ id, status }) => ({ id, status })), [{ id: '44', status: 'cancelled' }]);
  const detail = await worker.taskDetail(account, '44');
  assert.equal(detail.status, 'cancelled');
  assert.deepEqual(detail.logs.map(({ id, at, source }) => ({ id, at, source })), [
    { id: 'decline', at: '2026-12-12T07:36:00.000Z', source: undefined },
  ]);
});

for (const checkin of [true, false]) test('design upload after acceptance, checkin=' + checkin, async () => {
  let order = {
    id: 43, orderNo: 'DESIGN-43', technicianId: 103, status: 'PROCESSING', city: 'Shenzhen',
    mobileData: { type: 'renovation', state: 'design_confirm', contractSigned: true, serviceLocation },
    taskData: { phase: 'design', status: 'todo' },
  };
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    order: {
      findFirst: async () => structuredClone(order),
      findUnique: async () => structuredClone(order),
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    serviceItem: { findFirst: async () => null, findMany: async () => [] },
    technician: { findUnique: async () => ({ id: 103, role: 'BOTH', status: 'AVAILABLE', city: order.city, phone: '600103' }) },
    mobileAccount: { findUnique: async () => ({ id: 'qa-designer', kind: 'worker', technicianId: 103 }) },
    mobileContent: { findUnique: async () => ({
      value: { bank: 'QA Bank', last4: '1234', encryptedAccount: 'test-record' },
    }) },
    managementRecord: {
      deleteMany: async () => ({ count: 0 }),
      findUnique: async () => null,
      findMany: async () => [],
      findFirst: async () => ({ id: 'identity', data: { kind: 'real-name', technicianId: 103, status: 'APPROVED' } }),
    },
  };
  const admin = new OrdersService(prisma);
  const worker = new MobileWorkerService(prisma);
  const designer = { id: 'qa-designer', technicianId: 103 };
  order.address = '福保街道东方河套科技大厦, 深圳市, 广东省';
  await admin.uploadDesign(43, png, {});
  assert.equal((await worker.taskDetail(designer, '43')).status, 'todo');
  assert.equal((await worker.taskDetail(designer, '43')).address, '福保街道****');
  await assert.rejects(worker.taskDetail({ technicianId: 101 }, '43'), { status: 404 });
  const accepted = await worker.action(designer, '43', { action: 'accept' });
  assert.equal(accepted.address, order.address);
  assert.equal((await worker.taskDetail(designer, '43')).address, order.address);
  if (checkin) {
    await worker.action(designer, '43', { action: 'checkin', payload: { photos: [png], location } });
    assert.equal(order.taskData.checkin.photoCount, 1);
    assert.equal(order.taskData.checkin.latitude, undefined);
  }
  await worker.action(designer, '43', { action: 'design', payload: { files: [png] } });
  assert.equal(order.mobileData.designFiles.length, 2);
  assert.equal(!!order.taskData.checkin, checkin);
  assert.equal(order.taskData.status, 'waiting_confirm');
  assert.equal(order.technicianId, 103);
});

test('rejected construction assignments are safe to retry after another technician rejects', async () => {
  const assignment = (assigneeId) => ({ assigneeId, phase: 'construction', status: 'todo' });
  let order = {
    id: 42, orderNo: 'HF-42', technicianId: 101, status: 'PROCESSING',
    mobileData: { type: 'renovation', state: 'construction', contractSigned: true, designConfirmed: true },
    taskData: { constructionAssignments: { 101: assignment(101), 102: assignment(102) } },
  };
  let updates = 0;
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    order: {
      findUnique: async () => structuredClone(order),
      findMany: async () => [],
      update: async ({ data }) => {
        updates++;
        return structuredClone(order = { ...order, ...data });
      },
    },
    technician: { updateMany: async () => ({ count: 1 }) },
    mobileAccount: { findUnique: async () => null },
    serviceItem: { findMany: async () => [] },
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
  };
  const workers = new MobileWorkerService(prisma);
  const reject = (technicianId) => workers.action({ technicianId }, '42', { action: 'reject' });
  assert.equal((await reject(101)).status, 'rejected');
  assert.equal((await reject(102)).status, 'rejected');
  assert.equal(order.status, 'PENDING');
  assert.equal(order.technicianId, null);
  assert.equal(order.technicianName, null);
  assert.equal(order.taskData.status, 'todo');
  assert.equal((await reject(101)).status, 'rejected');
  await assert.rejects(reject(999), { status: 409 });
  assert.equal(updates, 2);
  assert.equal(order.mobileData.state, 'construction');
});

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
    createdAt: new Date(),
    mobileData: {
      type: 'renovation', state: 'construction', serviceId: 7,
      contractSigned: true, designConfirmed: true, materialConfirmed: true,
      acceptanceItems: ['Final inspection'],
      acceptanceIssueOptions: ['Surface blemish'],
      paymentPlan: [{ name: '首付款', percent: 20 }, { name: '二期材料付款', percent: 30 }, { name: '尾款', percent: 50 }],
      payments: [{ id: 'first', status: 'paid', amount: 20 }, { id: 'material', status: 'paid', amount: 30 },
        { id: 'final', status: 'scheduled', amount: 50 }],
    },
    taskData: { phase: 'design', status: 'waiting_confirm', repairDays: 1, surveyArchive: { phase: 'survey' } },
  };
  const ids = [101, 102, 103];
  const workerById = id => ids.includes(id) ? {
    id, name: 'Worker ' + id, phone: '600' + id, skills: ['Renovation'],
    city: order.city, status: 'AVAILABLE', role: 'TECHNICIAN',
  } : null;
  const accounts = ids.map(technicianId => ({
    id: 'worker-' + technicianId, kind: 'worker', technicianId,
    state: { courses: [{ id: 'required', completed: true, examPassed: true }] },
  }));
  const ledger = new Map();
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    order: {
      findUnique: async () => structuredClone(order),
      findUniqueOrThrow: async () => structuredClone(order),
      findFirstOrThrow: async () => structuredClone(order),
      findFirst: async () => structuredClone(order),
      findMany: async () => [structuredClone(order)],
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    technician: {
      findUnique: async ({ where }) => workerById(where.id),
      findMany: async ({ where }) => where.id.in.map(workerById).filter(Boolean),
      updateMany: async () => ({ count: 1 }),
    },
    serviceItem: { findUnique: async () => ({ mobileData: { skills: ['Renovation'] } }), findMany: async () => [] },
    businessCenter: { findFirst: async () => null },
    managementRecord: {
      deleteMany: async () => ({ count: 0 }),
      findMany: async ({ where }) => where.module === 'courses' ? [{ id: 'required', data: {} }] : [],
      findFirst: async ({ where }) => where.module === 'worker-credentials'
        ? { data: { technicianId: where.OR[0].data.equals, kind: 'real-name', status: 'APPROVED' } } : null,
      findUnique: async ({ where }) => where.id === 'pipe'
        ? { module: 'materials', data: { name: 'Pipe', status: 'enabled', salePrice: 4 } } : ledger.get(where.id),
      create: async ({ data }) => ledger.set(data.id, data),
    },
    mobileAccount: {
      findUnique: async ({ where }) => accounts.find(a => a.technicianId === where.technicianId || a.id === where.id),
      update: async ({ where, data }) => Object.assign(accounts.find(a => a.id === where.id), data),
    },
    mobileContent: { findUnique: async () => ({
      value: { bank: 'QA Bank', last4: '1234', encryptedAccount: 'test-record' },
    }) },
  };
  const admin = new OrdersService(prisma);
  const workers = new MobileWorkerService(prisma);
  const customer = new MobileOrdersService(prisma, { settings: async () => ({}), warranty: async () => ({}) });
  const account = { id: 'customer' };
  await assert.rejects(customer.action(account, order.orderNo, { action: 'accept_work' }), { status: 400 });
  await assert.rejects(admin.assign(41, { technicianIds: [101, 999] }), { status: 409 });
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
      payload: { description: 'Work by ' + id, photos: [png], afterPhotos: [png] },
    });
  }
  assert.equal(order.taskData.repairLogs.length, 2);
  assert.equal(order.taskData.repairLogs[0].date, date);
  const existing = (await workers.taskDetail({ technicianId: 101 }, '41')).repairLogs[0];
  const teammate = (await workers.taskDetail({ technicianId: 102 }, '41')).repairLogs[0];
  await assert.rejects(workers.action({ technicianId: 101 }, '41', {
    action: 'log', payload: { description: 'Wrong photos', photos: teammate.beforePhotos, afterPhotos: existing.afterPhotos },
  }), { status: 400 });
  const revised = await workers.action({ technicianId: 101 }, '41', {
    action: 'log',
    payload: {
      description: 'Updated work notes',
      photos: [...existing.beforePhotos, png],
      afterPhotos: existing.afterPhotos,
    },
  });
  const extra = savedPhoto(revised.repairLogs[0].beforePhotos.slice(1));
  assert.notEqual(extra, savedPhoto(existing.beforePhotos));
  assert.deepEqual(revised.repairLogs, [{
    ...existing,
    description: 'Updated work notes',
    beforePhotos: [...existing.beforePhotos, extra],
  }]);
  assert.equal(order.taskData.repairLogs.length, 2);
  assert.equal((await workers.taskDetail({ technicianId: 102 }, '41')).repairLogs[0].description, 'Work by 102');
  const complete = { action: 'complete', payload: { photos: [png], oldPartPhotos: [png] } };
  for (const id of [101, 102]) {
    await workers.action({ technicianId: id }, '41', {
      action: 'addition',
      payload: { kind: 'material', catalogId: 'pipe', quantity: 2, reason: 'Required', amount: 0.01, photos: [png] },
    });
  }
  assert.equal(order.mobileData.additions.length, 2);
  assert.deepEqual(order.mobileData.additions.map(item => [item.name.en, item.amount]), [['Pipe', 8], ['Pipe', 8]]);
  await assert.rejects(workers.action({ technicianId: 101 }, '41', complete), { status: 409 });
  order.mobileData.additions.forEach((item) => { item.status = 'rejected'; });
  // A one-day assignment can finish with photos alone, even before a teammate accepts.
  order.taskData.constructionAssignments[101].repairLogs = [];
  const twoWorkers = structuredClone(order);
  const logs = order.taskData.repairLogs;
  for (const rejectFirst of [true, false]) {
    order = structuredClone(twoWorkers);
    await admin.assign(41, { technicianIds: [103] });
    order.taskData.constructionAssignments[101].repairLogs = [logs[0]];
    const reject = () => workers.action({ technicianId: 103 }, '41', { action: 'reject' });
    if (rejectFirst) await reject();
    await workers.action({ technicianId: 101 }, '41', complete);
    assert.equal(order.mobileData.state, 'construction');
    await workers.action({ technicianId: 102 }, '41', complete);
    if (!rejectFirst) {
      assert.equal(order.mobileData.state, 'construction');
      await reject();
    }
    assert.equal(order.mobileData.state, 'acceptance');
    assert.equal(order.taskData.status, 'waiting_confirm');
    assert.ok(order.taskData.completedAt);
    if (rejectFirst) {
      await customer.action(account, order.orderNo, {
        action: 'accept_work', payload: { checkedItems: ['Final inspection'] },
      });
      assert.equal(order.mobileData.payments[2].status, 'pending');
      continue;
    }
    await customer.action(account, order.orderNo, {
      action: 'reject_work', payload: { type: 'Surface blemish', reason: 'Marked wall' },
    });
    assert.equal(order.taskData.constructionAssignments[103].status, 'rejected');
  }
  order = twoWorkers;
  const colleague = order.taskData.constructionAssignments[102];
  order.taskData.constructionAssignments[102] = { ...colleague, status: 'todo', checkin: null, repairLogs: [] };
  await workers.action({ technicianId: 101 }, '41', complete);
  assert.equal((await workers.taskDetail({ technicianId: 102 }, '41')).status, 'todo');
  assert.equal((await workers.taskDetail({ technicianId: 101 }, '41')).status, 'waiting_confirm');
  order.taskData.constructionAssignments[102] = colleague;
  assert.equal(order.mobileData.state, 'construction');
  assert.equal(order.mobileData.payments[2].status, 'scheduled');
  assert.equal((await workers.taskDetail({ technicianId: 102 }, '41')).status, 'doing');
  await assert.rejects(customer.action(account, order.orderNo, { action: 'accept_work' }), { status: 400 });
  await workers.action({ technicianId: 102 }, '41', complete);
  assert.equal(order.mobileData.state, 'acceptance');
  assert.equal(order.taskData.status, 'waiting_confirm');
  assert.equal(order.mobileData.payments[2].status, 'scheduled');
  await assert.rejects(admin.assign(41, { technicianIds: [103] }), { status: 400 });
  await assert.rejects(workers.action({ technicianId: 102 }, '41', complete), { status: 409 });
  await assert.rejects(customer.action(account, order.orderNo, {
    action: 'reject_work', payload: { type: 'cleanup', reason: 'Incorrect category' },
  }), { status: 400 });
  const originalTechnician = order.technicianId;
  await customer.action(account, order.orderNo, {
    action: 'reject_work', payload: { type: 'Surface blemish', reason: 'Marked wall' },
  });
  assert.equal(order.mobileData.acceptanceRejections[0].type, 'Surface blemish');
  assert.equal(order.status, 'PROCESSING');
  assert.equal(order.technicianId, originalTechnician);
  assert.equal(order.taskData.status, 'doing');
  assert.equal(order.mobileData.state, 'rectification');
  for (const id of [101, 102]) {
    const rework = await workers.taskDetail({ technicianId: id }, '41');
    assert.equal(rework.status, 'doing');
    assert.equal(rework.orderState, 'rectification');
    assert.ok(rework.checkin);
    assert.deepEqual(rework.repairLogs, []);
    await workers.action({ technicianId: id }, '41', {
      action: 'log',
      payload: { description: 'Rework by ' + id, photos: [png], afterPhotos: [png] },
    });
    await workers.action({ technicianId: id }, '41', complete);
  }
  await assert.rejects(customer.action(account, order.orderNo, { action: 'accept_work' }), { status: 400 });
  const accepted = await customer.action(account, order.orderNo, {
    action: 'accept_work', payload: { checkedItems: ['Final inspection'] },
  });
  assert.deepEqual(accepted.acceptanceIssueOptions, ['Surface blemish']);
  assert.ok(order.mobileData.acceptedAt);
  assert.equal(order.mobileData.payments[2].status, 'pending');
  assert.equal(order.status, 'PROCESSING');
});
