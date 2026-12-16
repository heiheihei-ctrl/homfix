const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ServicesService } = require('../dist/services/services.service');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { quotePaymentSchedule } = require('../dist/mobile/mobile-quote-pricing');

const split = [{ name: '首付款', percent: 70 }, { name: '尾款', percent: 30 }];
const renovationSplit = [
  { name: '首付款', percent: 20 },
  { name: '二期材料付款', percent: 30 },
  { name: '尾款', percent: 50 },
];

test('services default to 70/30 or 20/30/50 and retain custom plans', async () => {
  const admin = new ServicesService({
    mobileContent: { findUnique: async () => ({ value: [{ id: 'plumbing' }, { id: 'renovation' }] }) },
    serviceItem: { findMany: async () => [], create: async ({ data }) => data },
  });
  const input = { name: 'Pipe repair', categoryId: 'plumbing', basePrice: 100 };
  const repair = await admin.create(input);
  assert.deepEqual(repair.paymentNodes, split);
  assert.deepEqual(repair.mobileData.paymentNodes, split);
  const custom = [{ name: '首付款', percent: 60 }, { name: '尾款', percent: 40 }];
  assert.deepEqual((await admin.create({ ...input, paymentNodes: custom })).paymentNodes, custom);
  const renovation = await admin.create({ ...input, categoryId: 'renovation' });
  assert.deepEqual(renovation.paymentNodes, renovationSplit);
  assert.deepEqual(renovation.mobileData.paymentNodes, renovationSplit);
  const customRenovation = renovationSplit.map((node, index) => ({ ...node, percent: [25, 30, 45][index] }));
  const configured = await admin.create({ ...input, businessType: 'RENOVATION', paymentNodes: customRenovation });
  assert.deepEqual(configured.paymentNodes, customRenovation);
});

async function bookService(mobileData) {
  const city = 'Kuala Lumpur';
  const account = { id: 'buyer', state: { houses: [{ id: 'home', countryCode: 'MY', city, addressLine: 'Jalan Ampang' }] } };
  let order;
  const db = {
    $transaction: run => run(db), $queryRaw: async () => [],
    serviceItem: { findUniqueOrThrow: async () => ({
      name: 'Plumbing', category: 'PLUMBING', cities: [city], basePrice: 40, mobileData,
    }) },
    mobileAccount: {
      findUnique: async () => null, findUniqueOrThrow: async () => account,
      update: async ({ data }) => Object.assign(account, data),
    },
    mobilePaymentCheckout: { create: async ({ data }) => data },
    order: {
      create: async ({ data }) => (order = { ...data, id: 1 }),
      findFirst: async () => structuredClone(order),
      update: async ({ data }) => Object.assign(order, data),
    },
  };
  const orders = new MobileOrdersService(db, {
    service: async () => ({ id: '7', centerId: 'center' }),
    centers: async () => [{ id: 'center', city }],
    settings: async () => ({}), warranty: async () => ({ days: 0, terms: '' }),
  }, { ensureConfigured() {}, checkout: async () => 'https://example.test/checkout' });
  orders.view = async row => row;
  await orders.create(account, {
    houseId: 'home', serviceId: '7', contactName: 'Buyer', contactPhone: '0123456789',
    scheduledAt: new Date(Date.now() + 86400000).toISOString(),
  });
  order.status = 'PROCESSING';
  order.mobileData.state = 'repair_quote';
  order.taskData = { quote: { laborFee: 100.01, auxFee: 0, urgentFee: 0 } };
  const payments = () => order.mobileData.payments.map(line => [line.id, line.amount, line.status]);
  return { order, account, payments, act: action => orders.action(account, order.orderNo, { action }) };
}

test('a high-value repair with no deposit goes straight to construction without a contract', async () => {
  const { order, account, payments, act } = await bookService({
    businessType: 'REPAIR', paymentNodes: [{ name: '首付款', percent: 0 }, { name: '尾款', percent: 100 }],
  });
  order.taskData.quote.laborFee = 22800;
  await act('approve_quote');
  assert.equal(order.mobileData.state, 'repairing');
  assert.equal(order.taskData.phase, 'construction');
  assert.equal(order.mobileData.contractNo, undefined);
  assert.equal(account.state.contracts, undefined);
  assert.deepEqual(payments(), [['first', 0, 'skipped'], ['final', 22800, 'scheduled']]);
});

test('high-value repairs go to payment and cannot sign even with a legacy contract number', async () => {
  const { order, account, payments, act } = await bookService({ businessType: 'REPAIR' });
  order.taskData.quote.laborFee = 22800;
  await act('approve_quote');
  assert.equal(order.mobileData.state, 'pay_first');
  assert.deepEqual(payments(), [['first', 15960, 'pending'], ['final', 6840, 'scheduled']]);
  assert.equal(order.mobileData.contractNo, undefined);
  assert.equal(account.state.contracts, undefined);
  Object.assign(order.mobileData, { contractNo: 'legacy', contractSigned: false });
  await assert.rejects(act('sign_contract'), { status: 409 });
  assert.equal((await act('pay')).checkoutUrl, 'https://example.test/checkout');
});

test('booking an unconfigured repair releases 70% at quote approval and the balance at acceptance', async () => {
  const { order, payments, act } = await bookService({ paymentNodes: [] });
  assert.deepEqual(order.mobileData.paymentPlan, split);
  await act('approve_quote');
  assert.deepEqual(payments(), [['first', 70.01, 'pending'], ['final', 30, 'scheduled']]);
  order.mobileData.payments[0].status = 'paid';
  order.mobileData.state = 'repair_acceptance';
  order.taskData.status = 'waiting_confirm';
  await act('accept_work');
  assert.deepEqual(payments(), [['first', 70.01, 'paid'], ['final', 30, 'pending']]);
});

test('renovations release 20/30/50 at design, material confirmation and acceptance', async () => {
  const { order, payments, act } = await bookService({ businessType: 'RENOVATION' });
  assert.deepEqual(order.mobileData.paymentPlan, renovationSplit);
  await act('approve_quote');
  assert.deepEqual(payments(), [['first', 20, 'scheduled'], ['material', 30.01, 'scheduled'], ['final', 50, 'scheduled']]);
  assert.ok(order.mobileData.contractNo);
  assert.equal(order.mobileData.contractSigned, false);
  order.mobileData.designFiles = ['plan.pdf'];
  await act('sign_contract');
  assert.equal(order.mobileData.contractSigned, true);
  assert.equal(order.mobileData.state, 'design_confirm');
  await act('confirm_design');
  assert.deepEqual(payments().map(line => line[2]), ['pending', 'scheduled', 'scheduled']);
  order.mobileData.payments[0].status = 'paid';
  order.mobileData.state = 'material_confirm';
  await act('confirm_material');
  assert.deepEqual(payments().map(line => line[2]), ['paid', 'pending', 'scheduled']);
  order.mobileData.payments[1].status = 'paid';
  order.mobileData.state = 'acceptance';
  order.taskData.status = 'waiting_confirm';
  await act('accept_work');
  assert.deepEqual(payments().map(line => line[2]), ['paid', 'paid', 'pending']);
});

test('historical repairs without a payment plan retain the original single payment', () => {
  const lines = quotePaymentSchedule({ type: 'repair', paymentPlan: [] }, 100);
  assert.deepEqual(lines.map(line => [line.id, line.amount]), [['repair', 100]]);
});
