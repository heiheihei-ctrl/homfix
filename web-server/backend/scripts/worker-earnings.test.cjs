const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadWorkerEarnings, loadWorkboardEarnings } = require('../dist/common/utils/worker-earnings');

test('completed teammates share cents once, excluding rejected and unfinished assignments', async () => {
  const issuedAt = Date.now();
  const order = (id, amount, team) => ({
    id, orderNo: String(id), serviceName: 'Repair', amount: 130, technicianId: 57, updatedAt: new Date(issuedAt),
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
    technician: { findUnique: async () => ({ role: 'TECHNICIAN' }),
      findMany: async ({ where }) => [{ id: where.id, role: 'TECHNICIAN' }] },
    managementRecord: { findMany: async () => [] },
    serviceItem: { findMany: async () => [] },
    technicianSettlement: { findMany: async () => [{ orderNo: '1' }] },
    payment: { groupBy: async () => [{ orderNo: '1', status: 'SUCCESS', _sum: { amount: 130 } }] },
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

const actor = { id: 7, username: 'finance' };
test('settling a teammate leaves other completed teammates with the same name pending', async () => {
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
    technician: { findMany: async ({ where }) => [1, 2].filter(id => !where.id || where.id === id)
      .map(id => ({ id, name: 'Renamed', role: 'TECHNICIAN' })) },
    managementRecord: { findMany: async () => [] },
    order: { findMany: async () => [structuredClone(row)], update: async ({ data }) => Object.assign(row, data) },
    serviceItem: { findMany: async () => [] },
    payment: { groupBy: async () => [{ orderNo: 'test', status: 'SUCCESS', _sum: { amount: 130 } }] },
    technicianSettlement: { findMany: async () => settled, create: async ({ data }) => settled.push(data) },
  };
  const admin = new FinanceService(prisma);
  const entries = await admin.settleTechnician(2, actor, 10);
  assert.deepEqual(entries.map(r => [r.technicianId, r.technicianName, r.payable, r.status]),
    [[1, 'Renamed', 10, 'PENDING'], [2, 'Renamed', 0, 'SETTLED']]);
  assert.equal(row.mobileData.crewSettlements[2].settledBy, actor.username);
  assert.equal(row.mobileData.crewSettlements[2].settledById, actor.id);
  assert.equal(settled.length, 0);
  const first = await loadWorkerEarnings(prisma, { technicianId: 1 });
  assert.equal(first.settled, 0);
  assert.equal(first.withdrawalBase, 10);
  assert.equal((await loadWorkerEarnings(prisma, { technicianId: 2 })).settled, 10);
  await admin.settleTechnician(1, actor, 10);
  await assert.rejects(admin.settleTechnician(2, actor, 10), { status: 409 });
  assert.equal(settled.length, 1);
});

function payoutFixture() {
  const account = { id: 'worker', technicianId: 1 };
  const bank = { bank: 'Test Bank', last4: '1234', encryptedAccount: 'private' };
  const orders = [];
  const receipts = [];
  const records = [];
  const settlements = [];
  function addOrder(amounts, details = {}) {
    const id = orders.length + 1;
    const orderNo = String(id);
    orders.push({
      id, orderNo, serviceName: 'Repair', amount: 19.99, technicianId: 1, updatedAt: new Date(),
      mobileData: { serviceSplit: { orderTotal: 19.99, technicianAmount: 10, platformAmount: 9.99 }, ...details },
    });
    for (const [status, amount] of Object.entries(amounts)) {
      receipts.push({ orderNo, status, _sum: { amount } });
    }
  }
  const db = {
    $transaction: run => run(db),
    $queryRaw: async parts => parts.join('').includes('mobile_accounts') ? [account] : orders,
    order: {
      findMany: async () => orders,
      update: async ({ where, data }) => Object.assign(orders.find(row => row.id === where.id), data),
    },
    mobileContent: { findUnique: async () => ({ value: bank }) },
    technician: { findMany: async () => [{ id: 1, name: 'Worker', role: 'TECHNICIAN' }] },
    serviceItem: { findMany: async () => [] },
    payment: { groupBy: async ({ by, where }) => {
      assert.deepEqual(by, ['orderNo', 'status']);
      assert.deepEqual(where.status.in, ['SUCCESS', 'REFUNDED']);
      return receipts;
    } },
    managementRecord: {
      findMany: async () => records,
      create: async ({ data }) => {
        const row = { id: String(records.length), ...data };
        records.push(row);
        return row;
      },
    },
    technicianSettlement: { findMany: async () => settlements, create: async ({ data }) => settlements.push(data) },
  };
  const { FinanceService } = require('../dist/finance/finance.service');
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  return { account, addOrder, bank, records, orders, worker: new MobileWorkerService(db), admin: new FinanceService(db) };
}

test('both payout paths require full net receipts and exclude active claims', async () => {
  const { account, addOrder, worker, admin } = payoutFixture();
  addOrder({});
  addOrder({ SUCCESS: 19.98 });
  addOrder({ SUCCESS: 19.99, REFUNDED: 0.01 });
  addOrder({ SUCCESS: 19.99 }, { refundRequest: { status: 'pending' } });
  addOrder({ SUCCESS: 19.99 }, { afterSale: { status: 'PROCESSING' } });
  assert.equal((await worker.earnings(account)).withdrawable, 0);
  assert.deepEqual(await admin.settlements(), []);
  await assert.rejects(admin.settleTechnician(1, actor, 10), { status: 409 });
  addOrder({ SUCCESS: 20, REFUNDED: 0.01 });
  assert.equal((await worker.earnings(account)).withdrawable, 10);
  assert.equal((await admin.settlements())[0].payable, 10);
});

test('bound card and per-order holds prevent duplicate payouts, including partial requests', async () => {
  const { account, bank, addOrder, records, orders, worker, admin } = payoutFixture();
  addOrder({ SUCCESS: 19.99 });
  addOrder({ SUCCESS: 19.99 });
  const result = await worker.withdraw(account, { amount: 12.32, method: 'CASH', account: 'untrusted' });
  const record = records[0].data;
  assert.equal(result.withdrawable, 7.68);
  assert.deepEqual(record.allocations, [{ orderNo: '1', amount: 10 }, { orderNo: '2', amount: 2.32 }]);
  assert.equal(record.account, 'Test Bank ****1234');
  assert.equal(record.method, 'BANK_TRANSFER');
  assert.equal(JSON.stringify(record).includes(bank.encryptedAccount), false);
  assert.equal((await admin.settlements())[0].status, 'WITHDRAWING');
  await assert.rejects(worker.withdraw(account, { amount: 7.69 }), { status: 400 });
  await assert.rejects(admin.settleTechnician(1, actor, 20), { status: 409 });
  record.status = 'PAID';
  assert.equal((await worker.earnings(account)).settled, 12.32);
  assert.equal((await admin.settlements())[0].payable, 7.68);
  await admin.settleTechnician(1, actor, 7.68);
  assert.equal(orders[1].mobileData.crewSettlements[1].amount, 7.68);
  assert.equal((await worker.earnings(account)).withdrawable, 0);
  assert.equal((await admin.settlements())[0].payable, 0);
  delete bank.encryptedAccount;
  await assert.rejects(worker.withdraw(account, { amount: 1, account: 'override' }), { status: 409 });
});

test('legacy withdrawals remain deducted once and rejection restores the reserved balance', async () => {
  const { account, addOrder, records, worker, admin } = payoutFixture();
  addOrder({ SUCCESS: 19.99 });
  records.push({ data: { amount: 3, status: 'PAID', technicianId: '1' } });
  await worker.withdraw(account, { amount: 7 });
  assert.equal((await worker.earnings(account)).withdrawable, 0);
  records[1].data.status = 'REJECTED';
  assert.equal((await worker.earnings(account)).withdrawable, 7);
  await admin.settleTechnician(1, actor, 7);
  addOrder({ SUCCESS: 19.99 });
  assert.equal((await worker.earnings(account)).withdrawable, 10);
  assert.equal((await admin.settlements())[0].payable, 10);
});
