const assert = require('node:assert/strict');
const { test } = require('node:test');
const { png, location, serviceLocation } = require('./worker-image-fixture.cjs');
const { effectiveWarrantyUntil, isWithinWarranty, resolveWarranty } = require('../dist/mobile/mobile-warranty');

test('the latest explicit service rule caps a historical warranty from acceptance time', () => {
  const details = {
    acceptedAt: '2026-12-09T07:44:59.444Z',
    warrantyUntil: '2027-01-08T07:44:59.444Z',
  };
  const rule = (days) => ({ days, serviceIds: ['1'] });
  const policy = resolveWarranty([rule(1), rule(2)], 30, { id: '1' });
  const cutoff = effectiveWarrantyUntil(details, policy);
  assert.equal(cutoff, '2026-12-11T07:44:59.444Z');
  assert.equal(isWithinWarranty(cutoff, Date.parse(cutoff) - 1), true);
  assert.equal(isWithinWarranty(cutoff, Date.parse(cutoff)), false);
  assert.equal(effectiveWarrantyUntil(details, resolveWarranty([], 1, { id: '1' })), details.warrantyUntil);
});
const { AfterSalesService } = require('../dist/management/after-sales.service');
const { AssurePayClient } = require('../dist/mobile/assure-pay-client');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { PaymentCallbackController } = require('../dist/mobile/payment-callback.controller');
const { validVisit, hasVisitSlot } = require('../dist/mobile/after-sales-rework');

const admin = { role: 'admin', username: 'Test' };
const invoice = 'HF-' + '1'.repeat(29);
const compensate = { decision: 'COMPENSATE', amount: 10.25 };
const date = new Date(Date.now() + 3 * 86400000);
date.setUTCHours(1, 0, 0, 0);
const appointmentAt = date.toISOString();

function setup() {
  const order = {
    id: 2, orderNo: 'HMF-2', status: 'PROCESSING', customerId: 'client', city: 'Shenzhen',
    technicianId: 3, technicianName: 'Lead', customerName: 'Customer',
    scheduledAt: new Date(0), taskData: { status: 'done', phase: 'construction' },
    mobileData: {
      centerId: 4, state: 'after_sale', warrantyUntil: appointmentAt,
      payments: [{ amount: 50, status: 'paid', receiptNo: invoice }], serviceSplit: { paid: true },
      afterSale: { status: 'PROCESSING', ticketId: 'ticket', reason: 'Leak' },
    },
  };
  const ticket = { id: 'ticket', createdAt: new Date(), data: {
    orderNo: order.orderNo, status: 'PROCESSING', issue: 'Leak',
  } };
  const events = [];
  const receipts = [{ receiptNo: invoice, orderNo: order.orderNo, status: 'SUCCESS', method: 'FPX', amount: 50 }];
  const checkout = { orderNo: order.orderNo, invoice, payUnique: 'payment', amount: 50 };
  const db = {
    $transaction: async (fn) => fn(db), $queryRaw: async () => [],
    technician: { findUnique: async () => ({ role: 'BOTH', status: 'AVAILABLE' }) },
    order: {
      findFirst: async ({ where }) => where.customerId === order.customerId ? structuredClone(order) : null,
      findMany: async () => [structuredClone(order)], findUnique: async () => structuredClone(order),
      update: async ({ data }) => Object.assign(order, data),
    },
    managementRecord: {
      findFirst: async () => structuredClone(ticket), findMany: async () => [structuredClone(ticket)],
      update: async ({ data }) => Object.assign(ticket, data), create: async () => ({}),
    },
    mobileAccount: {
      findUnique: async ({ where }) => where.technicianId === 3 || where.id === 'worker'
        ? { id: 'worker', kind: 'worker', blocked: false } : { id: 'client', kind: 'customer' },
      update: async ({ where, data }) => events.push({ target: where.id, ...data.state.notifications[0] }),
    },
    mobilePaymentCheckout: {
      findMany: async () => [checkout], findUnique: async () => ({ ...checkout, order }),
    },
    payment: {
      findMany: async () => receipts.filter((p) => p.status === 'SUCCESS'),
      findUnique: async () => receipts[0], create: async ({ data }) => receipts.push(data),
    },
  };
  const gateway = {
    ensureConfigured: () => {}, verifyRefund: () => ({ invoiceNo: invoice, payUnique: 'refund' }),
    refund: async () => ({ applyNo: 'RA1', refundStatus: 'PENDING' }),
  };
  const service = new AfterSalesService(db, gateway);
  const mobile = new MobileOrdersService(db, { settings: async () => ({}) }, gateway);
  mobile.view = async (row) => row;
  return {
    order, ticket, receipts, gateway, events, db, service,
    handle: (input, actor = admin) => service.handle(ticket.id, input, actor),
    action: (action, payload = {}) => mobile.action({ id: order.customerId }, order.orderNo, { action, payload }),
    callback: () => new PaymentCallbackController(mobile, service).callback({ eventType: 'refund.succeeded' }),
  };
}

test('customer filters separate after-sales tickets from cancelled orders, including pending refunds', async () => {
  const { db, order, ticket } = setup();
  const customer = { id: order.customerId };
  const original = {
    ...order, createdAt: new Date(0), technicianId: null, status: 'COMPLETED',
    mobileData: { ...order.mobileData, state: 'completed' },
  };
  const cancelled = { ...original, id: 3, orderNo: 'HMF-3', status: 'CANCELLED', mobileData: { state: 'cancelled' } };
  const refunding = {
    ...cancelled, id: 4, orderNo: 'HMF-4',
    mobileData: { state: 'refund_pending', refundRequest: { status: 'pending' } },
  };
  db.order.findMany = async () => [original, cancelled, refunding];
  db.businessCenter = { findFirst: async () => null };
  const client = new MobileOrdersService(db, { orderServiceIcons: async () => new Map() });
  const ids = async (filter) => (await client.list(customer, filter)).items.map((item) => item.id);
  assert.deepEqual(await ids('after_sale'), ['ticket-' + ticket.id]);
  assert.deepEqual(await ids('cancelled'), [cancelled.orderNo, refunding.orderNo]);
  assert.deepEqual(await ids('completed'), [original.orderNo]);
});

test('independent repair ticket goes through dispatch, evidence and customer reinspection without reopening the order', async () => {
  const { db, order, ticket, handle, service } = setup();
  const customer = { id: order.customerId };
  const worker = { technicianId: order.technicianId };
  order.status = 'COMPLETED';
  order.mobileData.state = 'completed';
  delete order.mobileData.afterSale;
  order.serviceName = 'Pipe repair';
  order.mobileData.serviceLocation = serviceLocation;
  const original = structuredClone(order.taskData);
  db.serviceItem = { findMany: async () => [] };
  db.managementRecord.create = async ({ data }) => Object.assign(ticket, data);
  const client = new MobileOrdersService(db, {
    settings: async () => ({}), warranty: async () => ({ days: 30 }), orderServiceIcons: async () => new Map(),
  });
  client.view = async row => row;
  const tech = new MobileWorkerService(db);
  const ticketId = 'ticket-' + ticket.id;
  const visitId = 'rework-2-' + ticket.id;
  const act = (action, payload = {}) => client.action(customer, ticketId, { action, payload });
  const check = async (stage, state) => {
    const [adminTicket] = (await service.list(admin)).items;
    assert.equal(adminTicket.stage, stage);
    const [entry] = (await client.list(customer, 'after_sale')).items;
    assert.equal(entry.id, ticketId);
    assert.equal(entry.originalOrderId, order.orderNo);
    assert.equal(entry.afterSale.reworkStatus, state);
    assert.equal(order.status, 'COMPLETED');
    assert.equal(order.mobileData.state, 'completed');
    assert.deepEqual(order.taskData, original);
  };
  const request = { action: 'request_after_sale', payload: { reason: 'Leak', type: 'quality' } };
  await client.action(customer, order.orderNo, request);
  await check(1, undefined);
  await assert.rejects(client.action(customer, order.orderNo, request));
  await assert.rejects(client.detail(ticketId, 'another-customer'), { status: 404 });
  await handle({ decision: 'REWORK' });
  await check(2, 'AWAITING_APPOINTMENT');
  await assert.rejects(act('resolve_after_sale'), { status: 409 });
  await act('schedule_after_sale', { appointmentAt });
  await check(3, 'SCHEDULED');
  const visits = async () => (await tech.list(worker, 'after_sale', 'tech')).items;
  assert.equal((await visits())[0].id, visitId);
  await tech.action(worker, visitId, { action: 'checkin', payload: { photos: [png], location } });
  await check(3, 'IN_PROGRESS');
  await assert.rejects(act('resolve_after_sale'), { status: 409 });
  await tech.action(worker, visitId, { action: 'complete', payload: { photos: [png] } });
  await check(4, 'COMPLETED');
  assert.equal((await visits())[0].status, 'waiting_confirm');
  const result = await act('resolve_after_sale');
  assert.equal(result.afterSale.status, 'RESOLVED');
  await check(5, 'COMPLETED');
  assert.equal((await visits())[0].status, 'done');
  assert.equal(ticket.data.status, 'DONE');
  order.mobileData.afterSale = { ticketId: 'later', status: 'OPEN' };
  assert.equal((await client.detail(ticketId, customer.id)).afterSale.status, 'RESOLVED');
  assert.equal((await tech.taskDetail(worker, visitId)).status, 'done');
  await assert.rejects(act('cancel_after_sale'), { status: 409 });
});

test('legacy processing claim is selectable, decline requires a reason and closes the linked claim once', async () => {
  const { order, ticket, service, handle } = setup();
  const [item] = (await service.list(admin)).items;
  assert.equal(item.refundableAmount, 50);
  assert.equal(item.hasVisitSlot, true);
  assert.equal(item.technicianName, 'Lead');
  await assert.rejects(handle({ decision: 'DECLINE', reason: '   ' }), { status: 400 });
  const result = await handle({ decision: 'DECLINE', reason: '  Out of scope  ' });
  assert.equal(result.status, 'DONE');
  assert.equal(ticket.data.stage, 8);
  assert.equal(order.status, 'COMPLETED');
  assert.equal(order.mobileData.afterSale.status, 'RESOLVED');
  assert.equal(order.mobileData.afterSale.reason, 'Leak');
  assert.equal(order.mobileData.afterSale.decisionReason, 'Out of scope');
  await assert.rejects(handle({ decision: 'REWORK' }), { status: 409 });
});

test('branch isolation, nonparticipating technician and original transaction checks', async () => {
  const { handle, service, order, receipts } = setup();
  const branch = { role: 'branch', city: 'Shenzhen', businessCenterId: 5 };
  await assert.rejects(handle({ decision: 'REWORK' }, branch), { status: 404 });
  assert.equal((await service.list(branch)).total, 0);
  await assert.rejects(handle(compensate, { role: 'staff' }), { status: 403 });
  order.taskData.constructionAssignments = { 3: { status: 'rejected' } };
  await assert.rejects(handle({ decision: 'REWORK' }), { status: 400 });
  receipts[0].orderNo = 'OTHER';
  await assert.rejects(handle(compensate), { status: 400 });
});

test('warranty booking enforces future UTC+8 slots, allows the exact cutoff and dispatches once', async () => {
  const { action, order, handle, ticket, events } = setup();
  const at = Date.parse(appointmentAt);
  assert.ok(!hasVisitSlot(appointmentAt, at));
  assert.ok(!validVisit(at, appointmentAt, at));
  assert.ok(hasVisitSlot(appointmentAt, at - 1));
  const result = await handle({ decision: 'REWORK' });
  assert.equal(result.status, 'PROCESSING');
  assert.equal(result.technicianId, 3);
  assert.equal(order.mobileData.afterSale.reworkStatus, 'AWAITING_APPOINTMENT');
  assert.deepEqual(events.map((e) => e.target), ['client']);
  await assert.rejects(action('cancel'), { status: 409 });
  await assert.rejects(action('schedule_after_sale', { ticketId: 'old', appointmentAt }), { status: 409 });
  for (const when of [new Date(0), new Date(at + 4 * 3600000), new Date(at - 60000)]) {
    await assert.rejects(action('schedule_after_sale', { ticketId: 'ticket', appointmentAt: when.toISOString() }), { status: 400 });
  }
  await action('schedule_after_sale', { ticketId: 'ticket', appointmentAt });
  assert.equal(order.mobileData.afterSale.appointmentAt, appointmentAt);
  assert.equal(order.scheduledAt.getTime(), 0);
  assert.equal(ticket.data.reworkStatus, 'SCHEDULED');
  assert.equal(events[1].target, 'worker');
  assert.equal(events[1].params.taskId, 'rework-2-ticket');
  await assert.rejects(action('schedule_after_sale', { ticketId: 'ticket', appointmentAt }), { status: 409 });
  await action('cancel_after_sale', { ticketId: 'ticket' });
  assert.equal(ticket.data.cancelled, true);
  assert.equal(order.status, 'COMPLETED');
  assert.equal(events.length, 2);
});

test('expired warranty cannot be assigned', async () => {
  const { order, handle } = setup();
  order.mobileData.warrantyUntil = new Date(0).toISOString();
  await assert.rejects(handle({ decision: 'REWORK' }), { status: 400 });
});

test('disabled accounts and designer-only accounts cannot receive a warranty repair', async () => {
  for (const profile of [{ role: 'DESIGNER', status: 'AVAILABLE' }, { role: 'TECHNICIAN', status: 'DISABLED' }]) {
    const { handle, db } = setup();
    db.technician.findUnique = async () => profile;
    await assert.rejects(handle({ decision: 'REWORK' }), { status: 400 });
  }
});

test('original-order compensation stays pending until verified and records partial refund only once', async () => {
  const { handle, order, service, gateway, action, receipts, callback, ticket } = setup();
  for (const amount of [-1, 0, 10.001, 50.01, NaN]) {
    await assert.rejects(handle({ ...compensate, amount }), { status: 400 });
  }
  const result = await handle(compensate);
  assert.equal(result.applyNo, 'RA1');
  assert.equal(result.invoice, invoice);
  assert.equal(result.refundStatus, 'PENDING');
  assert.equal(ticket.data.status, 'PROCESSING');
  for (const name of ['cancel_after_sale', 'resolve_after_sale']) {
    await assert.rejects(action(name), { status: 409 });
  }
  await assert.rejects(handle(compensate), { status: 409 });
  await assert.rejects(callback(), { status: 502 });
  assert.equal(receipts.length, 1);
  gateway.refund = async (request) => {
    assert.equal(request.applyNo, 'RA1');
    assert.equal(request.refundId, result.refundId);
    return { applyNo: 'RA1', refundStatus: 'REFUNDED' };
  };
  assert.equal((await callback()).code, 0);
  assert.equal((await callback()).code, 0);
  assert.equal(receipts.length, 2);
  assert.equal(receipts[1].amount, 10.25);
  assert.equal(receipts[1].status, 'REFUNDED');
  assert.equal(receipts[0].status, 'SUCCESS');
  assert.equal(order.mobileData.afterSale.status, 'RESOLVED');
  assert.equal(order.mobileData.afterSale.refundStatus, 'REFUNDED');
  assert.equal(ticket.data.status, 'DONE');
  assert.equal(order.mobileData.serviceSplit.paid, true);
  assert.equal((await service.list(admin)).items[0].refundableAmount, 39.75);
});

test('ambiguous timeout reuses one refund number, stale sync cannot reapply after a rejection', async () => {
  const { handle, gateway } = setup();
  let first;
  gateway.refund = async (request) => { first = request; throw Error('offline'); };
  const pending = await handle(compensate);
  assert.equal(pending.refundNeedsSync, true);
  assert.equal(pending.refundId, first.refundId);
  gateway.refund = async (request) => {
    assert.deepEqual(request, first);
    return { refundStatus: 'FAILED', applyNo: 'RA1' };
  };
  const sync = { ...compensate, syncRefundId: pending.refundId };
  assert.equal((await handle(sync)).refundStatus, 'FAILED');
  await assert.rejects(handle(sync), { status: 409 });
  await assert.rejects(handle(compensate), { status: 409 });
  const rework = await handle({ decision: 'REWORK' });
  assert.equal(rework.refundStatus, undefined);
  assert.equal(rework.decision, 'REWORK');
});

test('merchant SDK signs refund and callback, rejects tampering or wrong application', async (t) => {
  const { MerchantClient } = await import('../../../apis/sdk/node/src/merchantClient.js');
  const cred = { ak: 'test-ak', sk: 'test-sk', cryptoKey: 'test-key' };
  const sdk = new MerchantClient('https://example.test', cred);
  const config = { ASSURE_PAY_AK: cred.ak, ASSURE_PAY_SK: cred.sk, ASSURE_PAY_CRYPTO_KEY: cred.cryptoKey,
    ASSURE_PAY_BASE_URL: 'https://example.test' };
  const client = new AssurePayClient({ get: (key) => config[key] });
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const refundId = 'RF-' + '2'.repeat(29);
  const request = { invoice, refundId, amount: 12.5 };
  global.fetch = async (url, { body, method, headers }) => {
    assert.equal(headers['X-Sign'], sdk.signRefund(headers['X-Timestamp'], headers['X-Nonce'],
      invoice, '', refundId, 12.5, 'HomFix after-sales compensation'));
    if (method === 'POST') assert.equal(JSON.parse(body).out_trade_no, invoice);
    else assert.equal(url.pathname, '/api/v1/refunds/RA1');
    return Response.json({ apply_no: 'RA1', out_refund_no: refundId, currency: 'MYR', amount: '12.50',
      status: method === 'POST' ? 'pending' : 'succeeded' });
  };
  await assert.rejects(client.refund({ ...request, amount: 0 }), { status: 400 });
  assert.equal((await client.refund(request)).refundStatus, 'PENDING');
  assert.equal((await client.refund({ ...request, applyNo: 'RA1' })).refundStatus, 'REFUNDED');
  global.fetch = async () => Response.json({ apply_no: 'RA2', out_refund_no: refundId, currency: 'MYR',
    amount: '12.50', status: 'succeeded' });
  await assert.rejects(client.refund({ ...request, applyNo: 'RA1' }), { status: 502 });
  const notify = { invoiceNo: invoice, payMethod: 'fpx', payUnique: 'channel-refund', payCurrency: 'MYR',
    ts: 12345678, nonce: 'abcdefgh', ak: cred.ak, eventType: 'refund.succeeded', refundNo: 'R1', refundAmount: 12.5 };
  notify.sign = sdk.sign(String(notify.ts), notify.nonce, 'assure-callback-v1',
    [invoice, 'fpx', 'channel-refund', 'MYR', notify.ts].join('|'));
  assert.equal(client.verifyRefund(notify).invoiceNo, invoice);
  assert.throws(() => client.verifyRefund({ ...notify, payUnique: 'other' }));
  assert.throws(() => client.verifyRefund({ ...notify, eventType: 'paid' }));
});
