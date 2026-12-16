const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  orderCommissionReader,
  snapshotOrderCommission,
  validateOrderSplit,
} = require('../dist/services/order-commission');
const { computeServiceSplit, readCommission } = require('../dist/services/service-commission');

test('defaults split 10% of labour and 70% of labour plus the visit fee', async () => {
  const config = { platformRate: 10 };
  const read = await orderCommissionReader({
    serviceItem: { findMany: async () => [{ id: 7, mobileData: config }] },
  });
  const order = {
    amount: 500,
    mobileData: { serviceId: 7 },
    taskData: { quote: { laborFee: 250, visitFee: 50, urgentFee: 20, auxFee: 180 } },
  };
  const split = read(order);
  assert.equal(split.designerAmount, 25);
  assert.equal(split.technicianAmount, 210);
  assert.equal(split.platformAmount, 265);
  assert.equal(split.platformRatio, 0.53);
  assert.equal(split.centerAmount, 0);
  assert.equal(split.centerRatio, 0);
  config.laborFee = 150;
  assert.equal(read(order).technicianAmount, 140);
  assert.equal(read(order).designerAmount, 15);
  Object.assign(config, { designerBase: 'LABOR_AND_VISIT', designerRate: 5, technicianRate: 25 });
  assert.equal(read(order).designerAmount, 10);
  assert.equal(read(order).technicianAmount, 50);
  order.mobileData.serviceSplit = { orderTotal: 500, centerAmount: 360, platformAmount: 50 };
  assert.deepEqual(read(order), order.mobileData.serviceSplit);
});

test('repair acceptance excludes the waived visit fee even when both quotes still show it', async () => {
  const db = { serviceItem: { findMany: async () => [{ id: 17, mobileData: {} }] } };
  const quote = { laborFee: 111, visitFee: 50 };
  const order = {
    amount: 111,
    mobileData: {
      type: 'repair',
      serviceId: '17',
      repairQuote: { ...quote, status: 'waiting_confirm', total: 111 },
    },
    taskData: { quote: { ...quote, status: 'confirmed' } },
  };
  const split = await snapshotOrderCommission(db, order);
  assert.equal(split.designerAmount, 11.1);
  assert.equal(split.technicianAmount, 77.7);
  assert.equal(split.platformAmount, 22.2);
  assert.equal(split.orderTotal, 111);
  assert.equal(order.taskData.quote.visitFee, 50);
  const read = await orderCommissionReader(db);
  assert.deepEqual(read({ ...order, taskData: { surveyArchive: order.taskData } }), split);
  assert.deepEqual(
    read({
      ...order,
      taskData: {},
      mobileData: { ...order.mobileData, repairConfirmedAt: '2026-12-16' },
    }),
    split,
  );
  const snapshot = { ...split, technicianAmount: 60, platformAmount: 39.9 };
  assert.deepEqual(
    read({ ...order, mobileData: { ...order.mobileData, serviceSplit: snapshot } }),
    snapshot,
  );
});

test('the visit fee still contributes to commission when charged', async () => {
  const read = await orderCommissionReader({ serviceItem: { findMany: async () => [] } });
  const order = {
    amount: 161,
    taskData: { quote: { laborFee: 111, visitFee: 50, status: 'confirmed' } },
  };
  for (const mobileData of [{ type: 'renovation' }, { cancellationFeePending: true }]) {
    assert.equal(read({ ...order, mobileData }).technicianAmount, 112.7);
  }
});

test('platform receives the exact balance in cents and excessive fixed payouts fail', () => {
  const config = readCommission({
    designerBase: 'ORDER_TOTAL',
    technicianBase: 'ORDER_TOTAL',
    designerRate: 50,
    technicianRate: 50,
  });
  const split = computeServiceSplit(config, 10.01);
  assert.equal(split.platformAmount, 0);
  assert.equal(split.designerAmount + split.technicianAmount, 10.01);
  const excessive = readCommission({ technicianMode: 'FIXED', technicianFixedAmount: 110 });
  assert.throws(() => validateOrderSplit(computeServiceSplit(excessive, 100)));
});
