const assert = require('node:assert/strict');
const { test } = require('node:test');
const { png } = require('./worker-image-fixture.cjs');
const { reviewDeadline, isReviewDue, reviewUnableOrder } =
  require('../dist/mobile/mobile-order-deadlines');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { mobileOrderState } = require('../dist/mobile/mobile-order-state');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { quotePricing } = require('../dist/mobile/mobile-quote-pricing');
const { OrdersService } = require('../dist/orders/orders.service');
const { applyAfterSalesStatus } = require('../dist/mobile/after-sales-status');

for (const [action, outcome] of [
  ['resolve_after_sale', 'RESOLVED'],
  ['cancel_after_sale', 'CANCELLED'],
]) {
  test(`customer action ${action} closes the linked after-sales ticket`, async () => {
    const account = { id: 'customer', state: {} };
    let order = {
      id: 46, orderNo: 'HF-46', status: 'PROCESSING', customerId: account.id,
      mobileData: { state: 'after_sale', afterSale: { status: 'OPEN', ticketId: 'ticket', reason: 'Issue' } },
      taskData: {},
    };
    order = { ...order, ...applyAfterSalesStatus(order, 'ticket', 'PROCESSING') };
    assert.equal(order.mobileData.afterSale.status, 'PROCESSING');
    let ticket = { id: 'ticket', data: { status: 'PROCESSING', issue: 'Issue' } };
    const prisma = {
      $transaction: async (work) => work(prisma),
      $queryRaw: async () => [],
      order: {
        findFirst: async () => structuredClone(order),
        update: async ({ data }) => (order = { ...order, ...data }),
      },
      managementRecord: {
        findFirst: async ({ where }) => {
          assert.deepEqual(where, { module: 'after-sales', id: 'ticket' });
          return ticket;
        },
        update: async ({ data }) => (ticket = { ...ticket, ...data }),
      },
    };
    const service = new MobileOrdersService(prisma, { settings: async () => ({}) });
    service.view = async (row) => row;
    const result = await service.action(account, order.orderNo, { action });
    assert.equal(result.status, 'COMPLETED');
    assert.equal(result.mobileData.afterSale.status, outcome);
    assert.equal(ticket.data.status, 'DONE');
    assert.equal(ticket.data.cancelled === true, outcome === 'CANCELLED');
    assert.equal(ticket.data.issue, 'Issue');
    await assert.rejects(service.action(account, order.orderNo, { action }), { status: 400 });
  });
}

async function pay(order, line) {
  let updated;
  const transaction = {
    mobilePaymentCheckout: { update: async () => undefined },
    payment: { create: async () => undefined },
    order: { update: async ({ data }) => { updated = { ...order, ...data }; } },
  };
  await new MobileOrdersService(transaction).recordPayment({
    transaction, order,
    checkout: { invoice: 'HF-TEST', entries: [line] },
    payment: { payMethod: 'fpx', payUnique: 'test', payAmount: line.amount },
  });
  return updated;
}

function fixture(dueAt, visitFee) {
  let order = {
    id: 40, status: 'PROCESSING',
    mobileData: {
      state: 'survey',
      unableReview: { status: 'pending', dueAt },
      payments: [{ id: 'repair', amount: 80, status: 'scheduled' }],
    },
    taskData: {
      status: 'unable',
      checkin: { at: new Date().toISOString() },
      logs: [{ id: 'checkin', text: { en: 'checkin' } }, { id: 'survey', text: { en: 'survey' } }],
      quote: { visitFee },
    },
  };
  const transaction = {
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
    order: {
      update: async ({ data }) => {
        order = { ...order, ...data };
        return order;
      },
    },
  };
  return (input) => reviewUnableOrder(transaction, order, input);
}

test('review times out after exactly 15 minutes', () => {
  const now = Date.now();
  const due = reviewDeadline(now);
  assert.equal(isReviewDue(due, now + 15 * 60_000 - 1), false);
  assert.equal(isReviewDue(due, now + 15 * 60_000), true);
});

test('manual rejection before the deadline returns the task to the technician', async () => {
  const review = fixture(reviewDeadline(), 20);
  const premature = await review({ actor: 'System', automatic: true, decision: 'approved' });
  assert.equal(premature.mobileData.unableReview.status, 'pending');
  const rejected = await review({ actor: 'Reviewer', decision: 'rejected' });
  assert.equal(rejected.mobileData.unableReview.status, 'rejected');
  assert.equal(rejected.taskData.status, 'doing');
});

test('a branch reviewer cannot decide a request assigned to another center in the same city', async () => {
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    order: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, { id: 40, city: 'Kuala Lumpur' });
        return { mobileData: { centerId: 2 } };
      },
    },
  };
  await assert.rejects(new OrdersService(prisma).reviewUnable(40, {
    actor: 'Reviewer', decision: 'rejected', city: 'Kuala Lumpur', centerId: 1,
  }), { status: 404 });
});

test('expired review generates one call-out fee and waits for payment', async () => {
  const review = fixture(reviewDeadline(Date.now() - 16 * 60_000), 20);
  const approved = await review({ actor: 'Reviewer', decision: 'rejected' });
  assert.equal(approved.mobileData.unableReview.reviewedBy, 'System');
  assert.equal(approved.mobileData.state, 'pay_first');
  assert.equal(approved.status, 'PROCESSING');
  assert.deepEqual(approved.mobileData.payments.map(({ id, status, amount }) => ({ id, status, amount })), [
    { id: 'repair', status: 'skipped', amount: 80 },
    { id: 'cancellation-visit', status: 'pending', amount: 20 },
  ]);
  assert.deepEqual(await review({ actor: 'System', automatic: true, decision: 'approved' }), approved);
  const paid = await pay(approved, approved.mobileData.payments[1]);
  assert.equal(paid.mobileData.state, 'cancelled');
  assert.equal(paid.status, 'CANCELLED');
  assert.equal(paid.mobileData.cancellationFeePending, false);
  assert.ok(paid.mobileData.payments[1].paidAt);
  assert.deepEqual(paid.taskData.checkin, approved.taskData.checkin);
  assert.deepEqual(paid.taskData.logs, approved.taskData.logs);
});

test('a confirmed legacy repair moves from waiting for payment to active repair once paid', () => {
  const order = {
    id: 37, status: 'PROCESSING', serviceName: 'Repair',
    mobileData: {
      state: 'repair_quote',
      type: 'repair',
      payments: [{ id: 'repair', amount: 65, status: 'pending' }],
    },
    taskData: {
      status: 'waiting_confirm',
      quote: { status: 'confirmed', confirmedAt: '2026-12-11T06:00:00Z' },
    },
  };
  assert.equal(mobileOrderState(order), 'pay_first');
  const technician = new MobileWorkerService({}).view(order);
  assert.equal(technician.status, 'waiting_payment');
  assert.deepEqual(technician.payments, []);

  order.mobileData.payments[0].status = 'paid';
  const worker = new MobileWorkerService({});
  assert.equal(mobileOrderState(order), 'repairing');
  assert.equal(worker.view(order).status, 'doing');
  assert.equal(worker.view(order).constructionWork, true);

  order.mobileData.state = 'repair_acceptance';
  assert.equal(worker.view(order).status, 'waiting_confirm');
});

test('multi-day repair is only completed after payment, construction logs and customer acceptance', async () => {
  const line = { id: 'repair', amount: 80, status: 'pending' };
  const checkin = { at: new Date().toISOString() };
  const order = {
    id: 41, orderNo: 'HF-41', status: 'PROCESSING', createdAt: new Date(), amount: 80,
    mobileData: { type: 'repair', state: 'pay_first', payments: [line] },
    taskData: { phase: 'survey', checkin, quote: { status: 'confirmed' } },
  };
  const paid = await pay(order, line);
  assert.equal(paid.status, 'PROCESSING');
  assert.equal(paid.mobileData.state, 'repairing');
  assert.equal(paid.taskData.phase, 'construction');
  assert.equal(paid.taskData.status, 'doing');
  assert.deepEqual(paid.taskData.checkin, checkin);
  assert.ok(paid.mobileData.payments[0].paidAt);
  assert.equal(paid.mobileData.logs[0].code, 'payment_received');
  assert.equal(paid.mobileData.logs[0].receiptNo, 'HF-TEST');

  let current = { ...paid, technicianId: 101, customerId: 'customer' };
  const prisma = {
    $transaction: async (action) => action(prisma),
    $queryRaw: async () => [],
    businessCenter: { findFirst: async () => null },
    technician: { findUnique: async () => null, update: async () => undefined },
    serviceItem: { findMany: async () => [] },
    mobileAccount: { findUnique: async () => null },
    managementRecord: { deleteMany: async () => ({ count: 0 }) },
    order: {
      findFirst: async () => structuredClone(current),
      findUnique: async () => structuredClone(current),
      findMany: async () => [],
      update: async ({ data }) => structuredClone(current = { ...current, ...data }),
    },
  };
  const worker = new MobileWorkerService(prisma);
  const customer = new MobileOrdersService(prisma, {
    settings: async () => ({}), warranty: async () => ({ days: 0, terms: '' }),
  });
  const technician = { technicianId: 101 };
  const account = { id: 'customer' };
  current.taskData.repairDays = 2;
  current.taskData.repairLogs = [{ date: '2025-01-01', description: 'First day' }];
  const complete = { action: 'complete', payload: { photos: [png] } };
  await assert.rejects(customer.action(account, current.orderNo, { action: 'accept_work' }), { status: 400 });
  await assert.rejects(worker.action(technician, '41', complete), { status: 409 });
  await worker.action(technician, '41', {
    action: 'log',
    payload: { description: 'Repaired the appliance', photos: [png], afterPhotos: [png] },
  });
  await worker.action(technician, '41', complete);
  assert.equal(current.mobileData.state, 'repair_acceptance');
  assert.equal(current.status, 'PROCESSING');
  await customer.action(account, current.orderNo, {
    action: 'reject_work', payload: { type: 'unresolved', reason: 'Still leaking' },
  });
  assert.equal(current.status, 'PROCESSING');
  assert.equal(current.technicianId, 101);
  assert.equal(current.mobileData.state, 'rectification');
  const rework = await worker.taskDetail(technician, '41');
  assert.equal(rework.status, 'doing');
  assert.deepEqual(rework.checkin, checkin);
  assert.deepEqual(rework.repairLogs, []);
  await worker.action(technician, '41', {
    action: 'log',
    payload: { description: 'Reworked the repair', photos: [png], afterPhotos: [png] },
  });
  await worker.action(technician, '41', complete);
  await customer.action(account, current.orderNo, { action: 'accept_work' });
  assert.equal(current.status, 'COMPLETED');
  assert.equal(current.taskData.status, 'done');
});

test('repair with a pending addition appears under confirmation until it is decided', async () => {
  const rows = [
    { id: 'repair', state: 'repairing', additions: [{ status: 'pending' }] },
    { id: 'construction', state: 'construction', additions: [{ status: 'approved' }] },
    { id: 'cancelled', state: 'cancelled', additions: [{ status: 'pending' }] },
  ];
  const service = new MobileOrdersService({ order: { findMany: async () => rows } });
  service.catalog = { orderServiceIcons: async () => new Map() };
  service.view = async (row) => row;
  const ids = async (filter) => (await service.list({ id: 'customer' }, filter)).items.map((item) => item.id);
  assert.deepEqual(await ids('confirmation'), ['repair']);
  assert.deepEqual(await ids('service'), ['construction']);
  assert.deepEqual(await ids('cancelled'), ['cancelled']);

  rows[0].additions[0].status = 'rejected';
  assert.deepEqual(await ids('confirmation'), []);
  assert.deepEqual(await ids('service'), ['repair', 'construction']);
});

for (const type of ['repair', 'renovation']) {
  test(`deadline processor reminds once without confirming the ${type} quote or using a coupon`, async () => {
    const account = { id: 'customer', state: {
      coupons: [{ id: 'no-minimum', status: 'unused', minSpend: 0, value: 30 }],
    } };
    let order = {
      id: 42, orderNo: 'HF-42', customerId: account.id, status: 'PROCESSING',
      createdAt: new Date(), amount: 80,
      mobileData: {
        type, state: 'repair_quote', quoteConfirmBy: reviewDeadline(Date.now() - 16 * 60_000),
      },
      taskData: { phase: 'survey', quote: {
        laborFee: 80, auxFee: 0, urgentFee: 0, status: 'waiting_confirm', revision: 'latest',
      } },
    };
    const prisma = {
      $transaction: async (action) => action(prisma),
      $queryRaw: async ([sql]) => sql.includes('AS unable') && order.mobileData.state === 'repair_quote'
        ? [order]
        : [],
      businessCenter: { findFirst: async () => null },
      managementRecord: { findMany: async () => [] },
      order: {
        findFirst: async () => structuredClone(order),
        update: async ({ data }) => (order = { ...order, ...data }),
      },
      mobileAccount: {
        findUnique: async () => account,
        findUniqueOrThrow: async () => account,
        update: async ({ data }) => Object.assign(account, data),
      },
    };
    const service = new MobileOrdersService(prisma, { settings: async () => ({}) });
    await service.processDeadlines();
    assert.equal(order.taskData.quote.status, 'waiting_confirm');
    assert.equal(order.taskData.quote.revision, 'latest');
    assert.equal(order.mobileData.quoteConfirmedAutomatically, undefined);
    assert.equal(order.mobileData.quoteConfirmBy, undefined);
    assert.equal(order.mobileData.state, 'repair_quote');
    assert.equal(order.status, 'PROCESSING');
    assert.equal(order.amount, 80);
    assert.equal(account.state.coupons[0].status, 'unused');
    assert.equal(order.mobileData.payments, undefined);
    assert.equal(account.state.notifications[0].code, 'repair_quote_reminder');
    assert.equal(account.state.notifications[0].orderId, order.orderNo);
    assert.equal(account.state.notifications.length, 1);
    await service.processDeadlines();
    assert.equal(account.state.notifications.length, 1);
  });
}

test('a no-minimum coupon can cover the full quote but a redeemed coupon cannot be reused', () => {
  const quote = { laborFee: 20, auxFee: 0, urgentFee: 0 };
  const state = { coupons: [
    { id: 'unused', status: 'unused', minSpend: 0, value: 30 },
    { id: 'redeemed', status: 'used', minSpend: 0, value: 30 },
  ] };
  const available = quotePricing(quote, {}, state, 'unused');
  assert.equal(available.payable, 0);
  assert.equal(available.discount, 20);
  assert.equal(available.coupon.id, 'unused');

  const used = quotePricing(quote, {}, state, 'redeemed');
  assert.equal(used.payable, 20);
  assert.equal(used.options.find((entry) => entry.id === 'redeemed').unavailable, 'used');
});
