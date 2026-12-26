const assert = require('node:assert/strict');
const { computeServiceSplit, readCommission } = require('../dist/services/service-commission.js');

const rule = readCommission({ laborFee: 100, designerRate: 10, technicianRate: 70,
  projectManagerMode: 'RATIO', projectManagerRate: 5, projectManagerBase: 'ORDER_TOTAL' });

const renovation = computeServiceSplit(rule, 200, 100, 20, true);
assert.equal(renovation.designerAmount, 10);
assert.equal(renovation.technicianAmount, 84);
assert.equal(renovation.projectManagerAmount, 10);
assert.equal(renovation.platformAmount, 96);

const repair = computeServiceSplit(rule, 200, 100, 20, false);
assert.equal(repair.projectManagerAmount, 0);
assert.equal(repair.platformAmount, 106);

const fixed = computeServiceSplit({ ...rule, projectManagerMode: 'FIXED', projectManagerFixedAmount: 25 },
  200, 100, 20, true);
assert.equal(fixed.projectManagerAmount, 25);
assert.equal(fixed.platformAmount, 81);

const over = computeServiceSplit({ ...rule, projectManagerRate: 80 }, 200, 100, 20, true);
assert.ok(over.platformAmount < 0);
