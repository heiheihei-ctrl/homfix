const assert = require('node:assert/strict');
const { test } = require('node:test');
const { plainToInstance } = require('class-transformer');
const { validateSync } = require('class-validator');
const { MobileCatalogService } = require('../dist/mobile/mobile-catalog.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { customerOrderTimeline } = require('../dist/mobile/customer-order-timeline');
const { ServicesService } = require('../dist/services/services.service');
const { UpdateServiceDto } = require('../dist/services/dto/service.dto');

test('service workflow settings enforce limits and round-trip without exposing worker options', async () => {
  const data = {
    urgentCalloutFee: 23.5,
    inspectionItems: ['Leak test'],
    possibleProblems: ['Leaking pipe'],
    quoteRecommendations: ['Replace seal'],
  };
  const dto = plainToInstance(UpdateServiceDto, data);
  assert.deepEqual(validateSync(dto), []);
  const tooMany = Array.from({ length: 7 }, (_, index) => String(index));
  const invalid = plainToInstance(UpdateServiceDto, {
    urgentCalloutFee: -1,
    inspectionItems: tooMany,
    possibleProblems: ['a'.repeat(13)],
    quoteRecommendations: [' '],
  });
  assert.deepEqual(
    validateSync(invalid).map(({ property }) => property).sort(),
    Object.keys(data).sort(),
  );

  let stored = { id: 2, code: 'PB-002', name: 'Pipe repair', basePrice: 20, mobileData: {} };
  const prisma = {
    serviceItem: {
      findUnique: async () => structuredClone(stored),
      update: async ({ data: changes }) => {
        stored = { ...stored, mobileData: changes.mobileData };
        return structuredClone(stored);
      },
    },
  };
  const admin = new ServicesService(prisma);
  const saved = await admin.update(stored.id, dto);
  for (const [key, value] of Object.entries(data)) assert.deepEqual(saved[key], value);
  const publicService = new MobileCatalogService(prisma).serviceView(stored, '1');
  assert.deepEqual(publicService.possibleProblems, data.possibleProblems);
  assert.equal(publicService.urgentCalloutFee, data.urgentCalloutFee);
  assert.equal(Object.hasOwn(publicService, 'inspectionItems'), false);
  assert.equal(Object.hasOwn(publicService, 'quoteRecommendations'), false);
  const cleared = await admin.update(stored.id, { possibleProblems: [], urgentCalloutFee: 0 });
  assert.deepEqual(cleared.possibleProblems, []);
  assert.deepEqual(cleared.inspectionItems, data.inspectionItems);
  assert.equal(cleared.urgentCalloutFee, 0);
});

test('worker detects configured items and cannot override the order call-out fee', async () => {
  let order = {
    id: 5,
    orderNo: 'REPAIR-5',
    amount: 380,
    technicianId: 22,
    status: 'PROCESSING',
    mobileData: {
      serviceId: 2,
      state: 'repair_dispatched',
      type: 'repair',
      serviceWorkflow: {
        urgentCalloutFee: 23.5,
        inspectionItems: ['Leak test'],
        quoteRecommendations: ['Replace seal'],
      },
    },
    taskData: {
      phase: 'survey',
      status: 'doing',
      checkin: { at: '2026-12-11T00:00:00.000Z' },
      verification: { complete: true },
    },
  };
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    order: {
      findUnique: async () => structuredClone(order),
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    serviceItem: { findUnique: async () => ({ basePrice: 360, mobileData: {} }) },
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
  };
  const worker = new MobileWorkerService(prisma);
  const account = { technicianId: 22 };
  await assert.rejects(worker.action(account, '5', {
    action: 'detect', payload: { items: ['Unconfigured'], result: 'Leak found' },
  }), { status: 400 });
  const inspected = await worker.action(account, '5', {
    action: 'detect', payload: { items: ['Leak test'], result: 'Leak found' },
  });
  assert.deepEqual(inspected.quoteRecommendations, ['Replace seal']);
  assert.deepEqual(inspected.detection.items, ['Leak test']);
  const quoted = await worker.action(account, '5', {
    action: 'quote',
    payload: { visitFee: 10, laborFee: 100, urgentFee: 999, solution: 'Replace seal' },
  });
  assert.equal(quoted.urgentCalloutFee, 23.5);
  assert.equal(quoted.quoteDraft.urgentFee, 23.5);
  assert.equal(order.taskData.quoteDraft.solution, 'Replace seal');
  assert.equal(quoted.serviceBasePrice, 360);
  assert.equal(quoted.quoteDraft.laborMin, 260);
  assert.equal(quoted.quoteDraft.laborMax, 460);
  const timeline = customerOrderTimeline(order.mobileData, order.taskData, null);
  assert.ok(!timeline.some((event) => event.code === 'worker_quote'));
});

test('repair labour references are display-only for both drafts and submitted quotes', async () => {
  for (const laborFee of [1, 42000]) {
    let order = {
      id: 6,
      orderNo: 'REPAIR-6',
      amount: 3800,
      technicianId: 22,
      status: 'PROCESSING',
      mobileData: { serviceId: 2, state: 'repair_dispatched', type: 'repair' },
      taskData: {
        phase: 'survey',
        status: 'doing',
        checkin: { at: '2026-12-16T00:00:00.000Z' },
        verification: { complete: true },
        detection: { result: 'Leak found' },
      },
    };
    const prisma = {
      $transaction: async (action) => action(prisma),
      $queryRaw: async () => [],
      order: {
        findUnique: async () => structuredClone(order),
        update: async ({ data }) => structuredClone((order = { ...order, ...data })),
      },
      serviceItem: { findUnique: async () => ({ basePrice: 3800, mobileData: {} }) },
      managementRecord: { deleteMany: async () => ({ count: 0 }) },
    };
    const worker = new MobileWorkerService(prisma);
    const act = (action, payload) => worker.action({ technicianId: 22 }, '6', { action, payload });
    const { quoteDraft } = await act('quote', { laborFee, solution: 'Replace seal', draft: true });
    assert.equal(quoteDraft.laborFee, laborFee);
    assert.equal(quoteDraft.laborMin, 2800);
    assert.equal(quoteDraft.laborMax, 4800);
    await act('submit-survey-quote', { revision: quoteDraft.revision });
    assert.equal(order.mobileData.repairQuote.laborFee, laborFee);
    assert.equal(order.mobileData.repairQuote.total, laborFee);
    assert.equal(order.mobileData.repairQuote.status, 'waiting_confirm');
    assert.equal(order.mobileData.state, 'repair_quote');
  }
});

test('customer history is newest first and shows submitted quotes, including genuine revisions', () => {
  const log = (id, action, time) => ({ id, text: { en: action }, at: `2026-12-12T${time}+08:00` });
  const draft = log('draft', 'quote', '14:59:00');
  const submitted = log('submitted', 'submit-survey-quote', '14:59:15');
  const revised = log('revised', 'submit-survey-quote', '14:59:45');
  const task = {
    surveyArchive: { logs: [revised, submitted, draft, log('accept', 'accept', '14:55:00')] },
    logs: [log('finished', 'complete', '15:28:00')],
  };
  const details = { logs: [{ id: 'rejection', text: { en: 'reject_work' }, time: '2026-12-12T15:30:00+08:00' }] };
  assert.deepEqual(customerOrderTimeline(details, task, null).map((event) => event.id),
    ['rejection', 'finished', 'revised', 'submitted', 'accept']);
  const direct = customerOrderTimeline({}, { logs: [log('legacy', 'quote', '14:59:00')] }, null);
  assert.equal(direct[0].code, 'worker_quote');
});

test('quote preview keeps the booked fee and resolves explicit legacy urgency', () => {
  const { readOrderWorkflow } = require('../dist/services/service-workflow');
  assert.equal(readOrderWorkflow({ urgent: true, serviceWorkflow: { urgentCalloutFee: 23.5 } }, {}).urgentCalloutFee, 23.5);
  assert.equal(readOrderWorkflow({ urgent: true, serviceWorkflow: { urgentCalloutFee: 0 } }, {}).urgentCalloutFee, 0);
  assert.equal(readOrderWorkflow({ urgent: true, urgentFee: 18 }, {}).urgentCalloutFee, 18);
  assert.equal(readOrderWorkflow({ urgent: true }, {}).urgentCalloutFee, 50);
  assert.equal(readOrderWorkflow({ urgent: true }, { quote: { urgentFee: 32 } }).urgentCalloutFee, 32);
  assert.equal(readOrderWorkflow({}, {}).urgentCalloutFee, 0);
});

test('order icons resolve configured services for current and legacy orders', async () => {
  const pipe = { id: 7, name: 'Pipe repair', category: 'PLUMBING', categoryId: 'drain',
    code: 'pipe', mobileData: { homeShortcutIcon: '/uploads/pipe.png' } };
  const catalog = new MobileCatalogService({
    serviceItem: { findMany: async () => [pipe, { ...pipe, id: 8, name: 'Shared' },
      { ...pipe, id: 9, name: 'Shared' }] },
  });
  const icons = await catalog.orderServiceIcons([
    { id: 1, serviceName: 'Old name', category: 'PLUMBING', mobileData: { serviceId: '7' } },
    { id: 2, serviceName: 'Pipe repair', category: 'PLUMBING', mobileData: {} },
    { id: 3, serviceName: 'Shared', category: 'PLUMBING', mobileData: {} },
  ]);
  assert.equal(icons.get(1).imageUrl, '/uploads/pipe.png');
  assert.deepEqual(icons.get(2), icons.get(1));
  assert.equal(icons.has(3), false);
});

test('acceptance translations stay aligned across blanks, reorder and deletion', async () => {
  let stored = { id: 2, code: 'PB-002', name: 'Pipe repair', basePrice: 20, mobileData: {} };
  const admin = new ServicesService({ serviceItem: {
    findUnique: async () => structuredClone(stored),
    update: async ({ data }) => (stored = { ...stored, mobileData: data.mobileData }),
  } });
  const localizedContent = {
    acceptanceItems: { 'zh-TW': ['水壓', '水量'], en: ['Pressure', 'Flow'], ms: ['', 'Aliran'] },
    acceptanceIssueOptions: { 'zh-TW': ['漏水'], en: ['Leak'], ms: ['Kebocoran'] },
  };
  const saved = await admin.update(2, {
    acceptanceItems: ['水压', '水量'], acceptanceIssueOptions: ['漏水'], localizedContent,
  });
  assert.deepEqual(saved.localizedContent.acceptanceItems, localizedContent.acceptanceItems);
  const sorted = await admin.update(2, { acceptanceItems: ['水量', '水压'] });
  assert.deepEqual(sorted.localizedContent.acceptanceItems.ms, ['Aliran', '']);
  const reduced = await admin.update(2, { acceptanceItems: ['水压'] });
  assert.deepEqual(reduced.localizedContent.acceptanceItems.en, ['Pressure']);
  assert.deepEqual(reduced.localizedContent.acceptanceIssueOptions, localizedContent.acceptanceIssueOptions);
});
