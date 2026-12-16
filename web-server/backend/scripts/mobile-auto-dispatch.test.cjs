const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MobileAutoDispatchService } = require('../dist/mobile/mobile-auto-dispatch.service');

test('dispatch reminders omit completed orders and resolved warranty visits and use catalog English', async () => {
  const worker = { id: 'worker-4', technicianId: 4 };
  const active = {
    id: 1, orderNo: 'QA-1', serviceName: '灯具电路', category: 'ELECTRICAL',
    technicianId: 4, status: 'PROCESSING', taskData: { status: 'todo' }, mobileData: { serviceId: 9 },
  };
  const complete = { ...active, id: 2, orderNo: 'QA-2', status: 'COMPLETED' };
  const rework = {
    ...complete, id: 3, orderNo: 'QA-3', mobileData: { afterSale: {
      ticketId: 'claim', technicianId: 4, decision: 'REWORK', status: 'RESOLVED',
      reworkStatus: 'COMPLETED', appointmentAt: '2026-12-14T03:00:00Z',
    } },
  };
  const notices = ['1', '2', 'rework-3-claim'].map((taskId, index) => ({
    code: 'auto_dispatched', orderId: 'QA-' + (index + 1), params: { taskId },
  }));
  const prisma = {
    mobileAccount: { findUnique: async () => ({ state: { notifications: notices } }) },
    order: { findMany: async () => [active, complete, rework] },
    serviceItem: { findMany: async () => [{ id: 9, mobileData: {
      localizedContent: { name: { en: 'Lighting repair' } },
    } }] },
  };
  const service = new MobileAutoDispatchService(prisma, {});
  const result = await service.notifications(worker);
  assert.deepEqual(result.map((notice) => [notice.orderId, notice.body.en]), [['QA-1', 'Lighting repair']]);
});

test('auto dispatch matches every required skill, then ranks by distance and rating', async () => {
  const order = {
    id: 18,
    city: 'Shenzhen',
    mobileData: { serviceId: 1, serviceLocation: { latitude: 22.5, longitude: 114 } },
  };
  const workers = [
    { id: 1, name: 'Near but unqualified', skills: ['electrical'], rating: 5 },
    { id: 2, name: 'Further away', skills: ['electrical', 'plumbing'], rating: 5 },
    { id: 3, name: 'Near with lower rating', skills: ['electrical', 'plumbing'], rating: 4 },
    { id: 4, name: 'Near with higher rating', skills: ['electrical', 'plumbing'], rating: 4.8 },
  ];
  const prisma = {
    mobileContent: { findUnique: async () => ({
      value: { bank: 'QA Bank', last4: '1234', encryptedAccount: 'test-record' },
    }) },
    serviceItem: { findUnique: async () => ({ mobileData: { skills: ['electrical', 'plumbing'] } }) },
    technician: { findMany: async () => workers },
    mobileAccount: { findUnique: async ({ where }) => ({ id: 'worker-' + where.technicianId, kind: 'worker', technicianId: where.technicianId }) },
    managementRecord: {
      findUnique: async () => null,
      findMany: async ({ where }) => {
        assert.deepEqual(where.id.in, [2, 3, 4].map((id) => 'worker-dispatch-location-' + id));
        return where.id.in.map((id) => ({
          id,
          data: { latitude: id.endsWith('-2') ? 22.6 : 22.51, longitude: 114 },
        }));
      },
    },
  };
  const service = new MobileAutoDispatchService(prisma, {
    rejectedTask: () => null,
    requireTraining: async () => {},
    assertNotBlacklisted: async () => {},
  });
  let assigned;
  service.claim = async (_order, account) => { assigned = account.technicianId; };
  await service.assign(order, new Date());
  assert.equal(assigned, 4);
});

function eligibleDb(status = 'APPROVED') {
  return {
    $queryRaw: async () => [],
    mobileAccount: { findUnique: async () => ({ id: 'worker', technicianId: 4, kind: 'worker', state: {} }) },
    technician: { findUnique: async () => ({ id: 4, name: 'Worker', skills: [], status: 'AVAILABLE' }) },
    mobileContent: { findUnique: async () => ({ value: { bank: 'Test', last4: '1234', encryptedAccount: 'ok' } }) },
    serviceItem: { findMany: async () => [] },
    managementRecord: { findFirst: async () => ({ data: { status } }), findMany: async () => [] },
  };
}

test('automatic dispatch in Kuala Lumpur keeps unlocated workers as a rating-based fallback', async () => {
  const order = { id: 18, city: 'Kuala Lumpur', address: 'Jalan Ampang', customerId: 'customer',
    mobileData: { serviceCountryCode: 'MY', serviceId: 1 } };
  const workers = [
    { id: 1, skills: ['plumbing'], rating: 4 },
    { id: 2, skills: ['plumbing'], rating: 4.8 },
    { id: 3, skills: ['electrical'], rating: 5 },
    { id: 4, skills: ['plumbing'], rating: 5 },
  ];
  const db = eligibleDb();
  db.technician.findMany = async ({ where }) => {
    assert.equal(where.city, order.city);
    assert.equal(where.status, 'AVAILABLE');
    return workers;
  };
  db.serviceItem.findUnique = async () => ({ mobileData: { skills: ['plumbing'] } });
  let blocked;
  db.mobileAccount.findUnique = async ({ where }) => where.id === 'customer' ? { state: {} } : {
    id: 'worker-' + where.technicianId, kind: 'worker', technicianId: where.technicianId,
    blocked: where.technicianId === blocked,
  };
  db.managementRecord.findUnique = async () => null;
  let locations = [];
  db.managementRecord.findMany = async ({ where }) => {
    assert.ok(order.mobileData.serviceLocation);
    assert.deepEqual(where.id.in, ['worker-dispatch-location-1', 'worker-dispatch-location-2']);
    assert.ok(where.updatedAt.gte instanceof Date);
    return locations;
  };
  const service = new MobileAutoDispatchService(db, { rejectedTask: (_, id) => id === 4 });
  const assigned = [];
  service.claim = async (_, account) => assigned.push(account.technicianId);
  await service.assign(order, new Date());
  order.mobileData.serviceLocation = { latitude: 3.139, longitude: 101.6869 };
  await service.assign(order, new Date());
  locations = [{ id: 'worker-dispatch-location-1', data: order.mobileData.serviceLocation }];
  await service.assign(order, new Date());
  blocked = 1;
  await service.assign(order, new Date());
  assert.deepEqual(assigned, [2, 2, 1, 2]);
});

test('manual grab accepts same-city jobs with no GPS or a distant GPS fix', async () => {
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  const account = { id: 'worker', technicianId: 4, kind: 'worker' };
  const technician = { id: 4, city: 'Kuala Lumpur', status: 'AVAILABLE', skills: [], name: 'Tech' };
  const order = { id: 1, orderNo: 'KL-1', serviceName: 'Repair', city: technician.city, address: 'Jalan Ampang',
    createdAt: new Date(), status: 'PENDING', amount: 40, mobileData: { serviceCountryCode: 'MY' } };
  const db = eligibleDb();
  db.$transaction = fn => fn(db);
  db.technician.findUniqueOrThrow = db.technician.findUnique = async () => technician;
  db.technician.updateMany = async () => ({ count: 1 });
  db.managementRecord.findUnique = async () => null;
  const accepted = [];
  db.order = {
    findMany: async ({ where }) => where.city === order.city ? [order] : [],
    findFirst: async () => order,
    update: async ({ data }) => accepted.push(data.technicianId),
  };
  const service = new MobileWorkerService(db);
  service.taskDetail = async () => ({ id: '1' });
  assert.equal((await service.grab(account))[0].distanceKm, null);
  await service.acceptGrab(account, '1');
  order.mobileData.serviceLocation = { latitude: 3.139, longitude: 101.6869 };
  db.managementRecord.findUnique = async ({ where }) => where.id === 'worker-dispatch-location-4'
    ? { module: 'worker-dispatch-location', updatedAt: new Date(), data: { latitude: 22.54, longitude: 114.06 } }
    : null;
  assert.ok((await service.grab(account))[0].distanceKm > 2000);
  await service.acceptGrab(account, '1');
  assert.deepEqual(accepted, [4, 4]);
  technician.city = 'Penang';
  assert.deepEqual(await service.grab(account), []);
});

test('designer board and detail match dispatch eligibility and preserve the design task on claim', async () => {
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  const { MobileController } = require('../dist/mobile/mobile.controller');
  const account = { id: 'worker', technicianId: 4, kind: 'worker' };
  const worker = { id: 4, name: 'YY', city: 'Kuala Lumpur', status: 'AVAILABLE', skills: [], role: 'DESIGNER' };
  const design = {
    id: 138, orderNo: 'KL-138', city: worker.city, serviceName: 'Renovation', amount: 4500,
    createdAt: new Date(), status: 'PENDING',
    address: 'PETRONAS Twin Towers, Kuala Lumpur City Centre, 50088, Kuala Lumpur, Kuala Lumpur',
    mobileData: { type: 'renovation', state: 'design_confirm', contractSigned: true, serviceId: 73 },
    taskData: { phase: 'design', status: 'todo', surveyArchive: { assigneeId: 25 },
      quote: { status: 'confirmed' }, repairDays: 3, materialSelection: { items: [] } },
  };
  const rows = [
    design,
    { ...design, id: 136, taskData: {}, mobileData: { state: 'repair_pending' } },
    { ...design, id: 139, taskData: { phase: 'construction' } },
    ...[{ contractSigned: false }, { designFiles: ['plan'] }, { designConfirmed: true },
      { rejectedTechnicians: { 4: { status: 'rejected' } } }, { state: 'material_confirm' }]
      .map((patch, index) => ({ ...design, id: 140 + index, mobileData: { ...design.mobileData, ...patch } })),
  ];
  const db = eligibleDb();
  db.$transaction = fn => fn(db);
  db.technician.findUniqueOrThrow = db.technician.findUnique = async () => worker;
  db.technician.updateMany = async () => ({ count: 1 });
  db.managementRecord.findUnique = async () => null;
  db.serviceItem.findMany = async () => [{ id: 73, mobileData: { skills: ['carpentry'] } }];
  db.serviceItem.findUnique = async () => (await db.serviceItem.findMany())[0];
  let saved;
  db.order = {
    findMany: async ({ where }) => rows.filter(row => !where.id || where.id === row.id),
    findFirst: async () => design,
    findUnique: async () => ({ ...design, ...saved }),
    update: async ({ data }) => { saved = data; },
  };
  const service = new MobileWorkerService(db);
  const controller = new MobileController(null, null, null, null, service);
  const get = (role, ...ids) => controller.workerRoute({
    account, method: 'GET', path: ['grab', ...ids], query: { role },
  });
  const board = await get('designer');
  assert.deepEqual(board.map(job => job.id), ['138']);
  assert.equal(board[0].address, 'PETRONAS Twin Towers, Kuala Lumpur City****');
  const detail = await get('designer', '138');
  assert.equal(detail.address, board[0].address);
  assert.deepEqual(detail.requiredSkills, []);
  assert.equal(await get('designer', '136'), null);
  assert.deepEqual(await get('tech'), []);
  worker.role = 'TECHNICIAN';
  assert.equal(await get('designer', '138'), null);
  await assert.rejects(service.acceptGrab(account, '138'), { status: 409 });
  worker.role = 'BOTH';
  assert.deepEqual((await get('tech')).map(job => job.id), ['136']);
  assert.deepEqual((await get('designer')).map(job => job.id), ['138']);
  worker.role = 'DESIGNER';
  db.order.findFirst = async () => ({ ...design, mobileData: { ...design.mobileData, designFiles: ['plan'] } });
  await assert.rejects(service.acceptGrab(account, '138'), { status: 409 });
  assert.equal(saved, undefined);
  db.order.findFirst = async () => design;
  const { task } = await service.acceptGrab(account, '138');
  assert.equal(saved.technicianId, worker.id);
  assert.equal(saved.status, 'PROCESSING');
  assert.equal(task.kind, 'design');
  assert.equal(task.status, 'doing');
  assert.equal(task.address, design.address);
  for (const key of ['phase', 'surveyArchive', 'quote', 'materialSelection', 'repairDays']) {
    assert.deepEqual(saved.taskData[key], design.taskData[key]);
  }
});

test('a failed atomic claim does not emit a dispatch message', async () => {
  const updatedAt = new Date('2026-12-11T04:00:00.000Z');
  const cutoff = new Date('2026-12-11T04:05:00.000Z');
  const prisma = {
    $transaction: (callback) => callback({
      ...eligibleDb(),
      order: {
        updateMany: async ({ where }) => {
          assert.equal(where.status, 'PENDING');
          assert.equal(where.technicianId, null);
          assert.deepEqual(where.updatedAt, { equals: updatedAt, lte: cutoff });
          return { count: 0 };
        },
      },
    }),
  };
  const service = new MobileAutoDispatchService(prisma, { assertRealNameVerified: async () => {} });
  await service.claim({ id: 18, updatedAt }, { technicianId: 4, id: 'worker' }, cutoff);
});

test('automatic dispatch leaves the order untouched without approved real-name credentials', async () => {
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  const prisma = {
    $transaction: (callback) => callback(prisma),
    ...eligibleDb('PENDING'),
    order: { updateMany: async () => assert.fail('unverified worker must not receive the order') },
  };
  const service = new MobileAutoDispatchService(prisma, new MobileWorkerService(prisma));
  await assert.rejects(
    service.claim({ id: 18 }, { technicianId: 4, id: 'worker' }, new Date()),
    (error) => error.getResponse().code === 'worker_realname_required',
  );
});

test('grab listings use the dispatch distance and omit it when the destination has no coordinates', async () => {
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  const order = {
    id: 1, serviceName: 'Repair', category: 'PLUMBING', amount: 40,
    createdAt: new Date(), mobileData: { serviceLocation: { latitude: 22.51, longitude: 114 } },
  };
  const db = {
    technician: { findUniqueOrThrow: async () => ({ id: 1, city: 'QA', status: 'AVAILABLE', skills: [] }) },
    order: { findMany: async ({ where }) => [
      { ...order, city: 'QA', address: 'QA Road 1', customerName: 'Alice', phone: '0123456789',
        mobileData: { ...order.mobileData, notes: 'Leaking pipe', photos: ['/uploads/qa.jpg'] } },
      { ...order, id: 2, mobileData: {} },
      { ...order, id: 3, address: 'QA Avenue, Shenzhen', customerId: 'qa-customer', mobileData: {} },
    ].filter((row) => where.id === undefined || where.id === row.id) },
    mobileAccount: { findMany: async () => [{
      id: 'qa-customer', state: {
        houses: [{ addressLine: 'QA Avenue', city: 'Shenzhen', latitude: 22.52, longitude: 114 }],
      },
    }] },
    serviceItem: { findMany: async () => [] },
    managementRecord: {
      findMany: async () => [],
      findUnique: async () => ({
        module: 'worker-dispatch-location', updatedAt: new Date(),
        data: { latitude: 22.5, longitude: 114 },
      }),
    },
  };
  const worker = new MobileWorkerService(db);
  const jobs = await worker.grab({ technicianId: 1 });
  assert.equal(jobs[0].address, 'QA Road****');
  assert.equal(jobs[0].photos, undefined);
  assert.equal(jobs[0].customerName, 'A***');
  assert.equal(jobs[0].phone, undefined);
  const detail = await worker.grabDetail({ technicianId: 1 }, '1');
  assert.equal(detail.customerName, 'A***');
  assert.equal(detail.phone, '012****6789');
  assert.equal(detail.address, 'QA Road****');
  assert.equal(detail.notes, 'Leaking pipe');
  assert.deepEqual(detail.photos, ['/uploads/qa.jpg']);
  assert.equal(await worker.grabDetail({ technicianId: 1 }, '999'), null);
  assert.deepEqual(jobs.map((job) => job.distanceKm), [1.1, null, 2.2]);
});

test('a typed mainland address supplies straight-line distance without a house pin', async (context) => {
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  const { geocodeChinaAddress } = require('../dist/mobile/mobile-amap-geocode');
  const oldKey = process.env.AMAP_WEBSERVICE_KEY;
  process.env.AMAP_WEBSERVICE_KEY = 'test-webservice-key';
  context.after(() => {
    if (oldKey === undefined) delete process.env.AMAP_WEBSERVICE_KEY;
    else process.env.AMAP_WEBSERVICE_KEY = oldKey;
  });
  const calls = [];
  context.mock.method(global, 'fetch', async (url) => {
    assert.equal(url.hostname, 'restapi.amap.com');
    assert.equal(url.pathname, '/v3/geocode/geo');
    assert.equal(url.searchParams.get('key'), 'test-webservice-key');
    calls.push(url.searchParams.get('address'));
    return Response.json({
      status: '1',
      geocodes: [{ location: '114.061159,22.543919', level: calls.length === 1 ? '门牌号' : '市' }],
    });
  });
  const house = {
    countryCode: 'CN', state: '广东省', city: '深圳市', streetAddress: '福中三路1号',
    addressLine: '1201室, 福中三路1号',
  };
  const order = {
    id: 10, customerId: 'qa', serviceName: 'Repair', category: 'PLUMBING', amount: 40,
    address: '1201室, 福中三路1号, 深圳市, 广东省', createdAt: new Date(), mobileData: {},
  };
  const db = {
    technician: { findUniqueOrThrow: async () => ({ id: 1, city: '深圳市', status: 'AVAILABLE', skills: [] }) },
    order: { findMany: async () => [order] },
    mobileAccount: { findMany: async () => [{ id: 'qa', state: { houses: [house] } }] },
    serviceItem: { findMany: async () => [] },
    managementRecord: {
      findMany: async () => [],
      findUnique: async () => ({
        module: 'worker-dispatch-location', updatedAt: new Date(),
        data: { latitude: 22.546, longitude: 114.056 },
      }),
    },
  };
  const worker = new MobileWorkerService(db);
  const [job] = await worker.grab({ technicianId: 1 });
  assert.equal(job.distanceKm, 0.1);
  assert.deepEqual(calls, ['广东省深圳市福中三路1号']);
  await worker.grab({ technicianId: 1 });
  assert.equal(calls.length, 1);
  assert.equal(await geocodeChinaAddress('Jalan Ampang, Kuala Lumpur', { countryCode: 'MY' }), null);
  assert.equal(calls.length, 1);
  assert.equal(await geocodeChinaAddress('未知门牌, 深圳市, 广东省'), null);
  assert.equal(calls.length, 2);

  const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
  const service = new MobileOrdersService({
    order: { findFirst: async () => ({
      ...order, technicianId: 1, status: 'PROCESSING', taskData: { status: 'doing' },
    }) },
    managementRecord: { findUnique: async () => ({
      module: 'mobile-arrival-location', updatedAt: new Date(),
      data: { technicianId: 1, latitude: 22.546, longitude: 114.056 },
    }) },
  });
  const arrival = await service.arrival({ id: 'qa', state: { houses: [house] } }, 'test-order');
  assert.equal(arrival.active, true);
  assert.deepEqual(arrival.position, { latitude: 22.546, longitude: 114.056 });
  assert.ok(arrival.destination);
  assert.equal(calls.length, 2);
});

test('booking accepts the open MYT window and only charges priority on the same local day', async (context) => {
  const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
  let now = Date.parse('2026-12-16T23:59:59+08:00');
  context.mock.method(Date, 'now', () => now);
  const created = [];
  const city = 'Kuala Lumpur';
  const db = {
    $transaction: run => run(db), $queryRaw: async () => [],
    serviceItem: { findUniqueOrThrow: async () => ({
      name: 'Repair', category: 'PLUMBING', cities: [city], basePrice: 40, mobileData: { urgentCalloutFee: 50 },
    }) },
    mobileAccount: { findUnique: async () => null },
    order: { create: async ({ data }) => { created.push(data); return data; } },
  };
  const service = new MobileOrdersService(db, {
    service: async () => ({ id: '7', centerId: 'center', icon: 'wrench' }),
    centers: async () => [{ id: 'center', city }],
  });
  service.view = async order => order;
  const account = { id: 'buyer', state: { houses: [{ id: 'home', countryCode: 'MY', city, addressLine: 'Jalan Ampang' }] } };
  const book = (scheduledAt, urgent) => service.create(account, {
    houseId: 'home', serviceId: '7', contactName: 'Buyer', contactPhone: '0123456789', scheduledAt, urgent,
  });
  const expired = error => error.getResponse().code === 'booking_future_appointment_required';
  await assert.rejects(book('2026-12-16T08:00:00+08:00', false), expired);
  await assert.rejects(book('2026-12-16T22:30:00+08:00', true), expired);
  await assert.rejects(book('2026-12-16T16:00:00Z', true),
    error => error.getResponse().code === 'booking_urgent_today_only');
  await book('2026-12-16T16:00:00+08:00', true);
  await book('2026-12-17T00:00:00+08:00', false);
  now = Date.parse('2026-12-17T00:00:00+08:00');
  await assert.rejects(book('2026-12-16T16:00:00+08:00', false), expired);
  await book('2026-12-16T16:00:00Z', true);
  assert.deepEqual(created.map(order => [order.mobileData.urgent, order.amount]), [[true, 90], [false, 40], [true, 90]]);
});

test('booking stores resolved coordinates and stays available if Amap is unavailable', async (context) => {
  const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
  const oldKey = process.env.AMAP_WEBSERVICE_KEY;
  process.env.AMAP_WEBSERVICE_KEY = 'test-webservice-key';
  context.after(() => {
    if (oldKey === undefined) delete process.env.AMAP_WEBSERVICE_KEY;
    else process.env.AMAP_WEBSERVICE_KEY = oldKey;
  });
  const requests = context.mock.method(global, 'fetch', async (url) => {
    if (url.searchParams.get('address').endsWith('2号')) return new Response(null, { status: 503 });
    return Response.json({
      status: '1', geocodes: [{ location: '114.061159,22.543919', level: '门址' }],
    });
  });
  const created = [];
  const service = new MobileOrdersService({
    $transaction(run) { return run(this); }, $queryRaw: async () => [],
    serviceItem: { findUniqueOrThrow: async () => ({
      name: 'Pipe repair', category: 'PLUMBING', mobileData: {}, cities: ['深圳市'], basePrice: 40,
    }) },
    mobileAccount: { findUnique: async () => null },
    order: { create: async ({ data }) => {
      created.push(data);
      return data;
    } },
  }, {
    service: async () => ({ id: '7', centerId: 'center', icon: 'wrench' }),
    centers: async () => [{ id: 'center', city: '深圳市' }],
  });
  service.view = async (order) => order;
  const houses = ['1号', '2号'].map((number, index) => ({
    id: String(index), countryCode: 'CN', state: '广东省', city: '深圳市',
    addressLine: '测试路' + number, streetAddress: '测试路' + number,
  }));
  const account = { id: 'buyer', state: { houses } };
  const input = {
    serviceId: '7', scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    contactName: 'Buyer', contactPhone: '13800000000',
  };

  await service.create(account, { ...input, houseId: '0' });
  assert.equal(created[0].mobileData.serviceCountryCode, 'CN');
  assert.equal(created[0].address, '测试路1号, 深圳市, 广东省');
  const { latitude, longitude } = created[0].mobileData.serviceLocation;
  assert.ok(Math.abs(latitude - 22.546) < 0.001);
  assert.ok(Math.abs(longitude - 114.056) < 0.001);

  await service.create(account, { ...input, houseId: '1' });
  assert.equal(created[1].mobileData.serviceLocation, null);
  assert.equal(requests.mock.callCount(), 2);
});

test('house search returns selectable coordinates and manual address edits replace stale coordinates', async (context) => {
  const { MobilePersonalService } = require('../dist/mobile/mobile-personal.service');
  const oldKey = process.env.AMAP_WEBSERVICE_KEY;
  process.env.AMAP_WEBSERVICE_KEY = 'test-webservice-key';
  context.after(() => {
    if (oldKey === undefined) delete process.env.AMAP_WEBSERVICE_KEY;
    else process.env.AMAP_WEBSERVICE_KEY = oldKey;
  });
  const requests = context.mock.method(global, 'fetch', async (url) => {
    if (url.pathname.endsWith('/inputtips')) {
      assert.equal(url.searchParams.get('citylimit'), 'true');
      return Response.json({ status: '1', tips: [
        { name: '测试大厦', address: '测试街12号', district: '广东省深圳市', location: '114.061159,22.543919' },
        { name: '无坐标', location: [] },
      ] });
    }
    const location = url.searchParams.get('address').endsWith('12号') ? '114.061159,22.543919' : '114.081159,22.583919';
    return Response.json({ status: '1', geocodes: [{ level: '门牌号', location }] });
  });
  const account = { id: 'buyer', state: { houses: [] } };
  const personal = new MobilePersonalService({
    $transaction(run) { return run(this); }, $queryRaw: async () => [],
    mobileAccount: { findUniqueOrThrow: async () => account, update: async ({ data }) => { account.state = data.state; } },
  });
  const [suggestion] = await personal.handle({
    account, method: 'GET', path: ['houses', 'suggestions'], body: {},
    query: { city: '深圳市', keywords: '测试大厦' },
  });
  assert.equal(suggestion.name, '测试大厦');
  assert.ok(Math.abs(suggestion.latitude - 22.546) < 0.001);
  const body = {
    countryCode: 'CN', city: '深圳市', state: '广东省', addressLine: '测试街12号',
    streetAddress: '测试街12号', contactName: 'Buyer', phone: '13800000000',
    latitude: 0, longitude: 0, injected: 'ignored',
  };
  const created = await personal.handle({ account, method: 'POST', path: ['houses'], body, query: {} });
  assert.equal(created.latitude, suggestion.latitude);
  assert.equal(created.injected, undefined);
  assert.equal(requests.mock.callCount(), 2);
  const edited = await personal.handle({
    account, method: 'PATCH', path: ['houses', created.id],
    body: { addressLine: '测试街13号', streetAddress: '测试街13号' }, query: {},
  });
  assert.ok(Math.abs(edited.latitude - created.latitude) > 0.01);
  assert.equal(account.state.houses[0].latitude, edited.latitude);
  assert.equal(requests.mock.callCount(), 3);
});
