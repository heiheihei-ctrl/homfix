const assert = require('node:assert/strict');
const { test } = require('node:test');
const { reviewDeadline, isReviewDue, reviewUnableOrder } =
  require('../dist/mobile/mobile-order-deadlines');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { OrdersService } = require('../dist/orders/orders.service');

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
    taskData: { status: 'unable', checkin: { at: new Date().toISOString() }, quote: { visitFee } },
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
});

test('repair is only completed after payment, construction logs and customer acceptance', async () => {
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
  const complete = { action: 'complete', payload: { photos: ['/finished.jpg'] } };
  await assert.rejects(customer.action(account, current.orderNo, { action: 'accept_work' }), { status: 400 });
  await assert.rejects(worker.action(technician, '41', complete), { status: 409 });
  await worker.action(technician, '41', {
    action: 'log',
    payload: { description: 'Repaired the appliance', photos: ['/before.jpg'], afterPhotos: ['/finished.jpg'] },
  });
  await worker.action(technician, '41', complete);
  assert.equal(current.mobileData.state, 'repair_acceptance');
  assert.equal(current.status, 'PROCESSING');
  await customer.action(account, current.orderNo, { action: 'accept_work' });
  assert.equal(current.status, 'COMPLETED');
  assert.equal(current.taskData.status, 'done');
});

for (const type of ['repair', 'renovation']) {
  test(`deadline processor confirms the latest ${type} quote without charging the customer`, async () => {
    const account = { id: 'customer', state: {} };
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
    assert.equal(order.taskData.quote.status, 'confirmed');
    assert.equal(order.taskData.quote.revision, 'latest');
    assert.equal(order.mobileData.quoteConfirmedAutomatically, true);
    assert.equal(order.mobileData.state, 'pay_first');
    assert.equal(order.status, 'PROCESSING');
    assert.equal(order.mobileData.payments.some((line) => line.status === 'paid' && line.amount > 0), false);
    assert.equal(account.state.notifications.length, 1);
    await service.processDeadlines();
    assert.equal(account.state.notifications.length, 1);
  });
}
