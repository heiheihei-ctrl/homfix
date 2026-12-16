const assert = require('node:assert/strict');
const { test } = require('node:test');
const { orderCommissionReader, validateOrderSplit } = require('../dist/services/order-commission');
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
