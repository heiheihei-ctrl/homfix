const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadWorkerEarnings, loadWorkboardEarnings } = require('../dist/common/utils/worker-earnings');

test('completed teammates share cents once, excluding rejected and unfinished assignments', async () => {
  const order = (id, amount, team) => ({
    id, orderNo: String(id), serviceName: 'Repair', technicianId: 57, updatedAt: new Date(),
    taskData: { constructionAssignments: team },
    mobileData: { serviceSplit: { technicianAmount: amount, designerAmount: 4, orderTotal: 130 } },
  });
  const team = { 58: { status: 'done' }, 55: { status: 'waiting_confirm' },
    57: { status: 'waiting_confirm' }, 59: { status: 'rejected' }, 60: { status: 'doing' } };
  const prisma = {
    order: { findMany: async ({ where }) => {
      assert.equal(where.status, 'COMPLETED');
      assert.equal(where.AND[0].OR[1].taskData.path[0], 'constructionAssignments');
      return [order(1, 20, team), order(2, 8.25, team), order(3, 10, {})];
    } },
    technician: { findUnique: async () => ({ role: 'TECHNICIAN' }) },
    serviceItem: { findMany: async () => [] },
    technicianSettlement: { findMany: async () => [{ orderNo: '1' }] },
    payment: { groupBy: async () => [{ orderNo: '1', _sum: { amount: 130 } }] },
  };
  for (const [technicianId, expected] of [[55, [6.67, 2.75]], [57, [6.67, 2.75, 10]],
    [58, [6.66, 2.75]], [59, []], [60, []], [61, []]]) {
    const result = await loadWorkerEarnings(prisma, { technicianId });
    assert.deepEqual(result.items.map(item => item.income), expected);
    assert.equal(result.settled, expected[0] ?? 0);
    const board = await loadWorkboardEarnings(prisma, { technicianId });
    assert.equal(board.monthEarnings, result.total);
    assert.equal(board.todayEarnings, result.total);
  }
});

test('settling a teammate leaves other completed teammates pending', async () => {
  const { FinanceService } = require('../dist/finance/finance.service');
  const row = {
    id: 1, orderNo: 'test', technicianId: 1, technicianName: 'A', serviceName: 'Repair', amount: 130,
    updatedAt: new Date(), mobileData: { serviceSplit: {
      technicianAmount: 20, orderTotal: 130, platformAmount: 13, centerAmount: 97, centerRatio: 97 / 130,
    } },
    taskData: { constructionAssignments: {
      1: { status: 'waiting_confirm', assigneeName: 'A' },
      2: { status: 'done', assigneeName: 'B' },
      3: { status: 'rejected', assigneeName: 'C' },
    } },
  };
  const settled = [];
  const prisma = {
    $transaction: async run => run(prisma), $queryRaw: async () => [{ id: 1 }],
    technician: { findMany: async () => [], findUnique: async () => ({ role: 'TECHNICIAN' }) },
    order: { findMany: async () => [structuredClone(row)], update: async ({ data }) => Object.assign(row, data) },
    serviceItem: { findMany: async () => [] },
    payment: { groupBy: async () => [{ orderNo: 'test', _sum: { amount: 130 } }] },
    technicianSettlement: { findMany: async () => settled, create: async ({ data }) => settled.push(data) },
  };
  const admin = new FinanceService(prisma);
  const entries = await admin.settleTechnician('B');
  assert.deepEqual(entries.map(r => [r.technicianName, r.payable, r.status]),
    [['A', 10, 'PENDING'], ['B', 10, 'SETTLED']]);
  assert.equal(settled.length, 0);
  const first = await loadWorkerEarnings(prisma, { technicianId: 1 });
  assert.equal(first.settled, 0);
  assert.equal(first.withdrawalBase, 0);
  assert.equal((await loadWorkerEarnings(prisma, { technicianId: 2 })).settled, 10);
  await admin.settleTechnician('A');
  await admin.settleTechnician('B');
  assert.equal(settled.length, 1);
});
