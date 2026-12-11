const assert = require('node:assert/strict');
const { test } = require('node:test');
const { applyTechnicianCredit, readTechnicianCredit, saveCreditSettings } =
  require('../dist/technicians/technician-credit');

function fixture() {
  const account = { id: 'tech-7', technicianId: 7, profile: { name: 'Technician' } };
  const records = new Map();
  const db = {
    $queryRaw: async () => [],
    mobileAccount: {
      findUnique: async () => account,
      update: async ({ data }) => Object.assign(account, data),
    },
    managementRecord: {
      findUnique: async ({ where }) => records.get(where.id) ?? null,
      upsert: async ({ where, create, update }) => records.set(where.id, records.has(where.id)
        ? { ...records.get(where.id), ...update } : create),
      create: async ({ data }) => records.set(data.id, { ...data, createdAt: new Date() }),
      findMany: async ({ where }) => [...records.values()].filter((record) => record.module === where.module),
      count: async ({ where }) => [...records.values()].filter((record) =>
        record.module === where.module && record.data.event === where.data.equals &&
        record.createdAt >= where.createdAt.gte).length,
    },
  };
  return { account, db };
}

const rule = (event, points, dailyLimit = 0) => ({
  event, name: event, points, dailyLimit, enabled: true, note: '',
});

test('rules reject unknown or duplicate events and invalid thresholds', async () => {
  const { db } = fixture();
  const settings = { initial: 100, maximum: 120, threshold: 60, rules: [] };
  for (const invalid of [
    { maximum: 90 },
    { threshold: 121 },
    { rules: [rule('UNSUPPORTED', -2)] },
    { rules: [rule('TECH_REJECT_TASK', -2), rule('TECH_REJECT_TASK', -1)] },
  ]) {
    await assert.rejects(saveCreditSettings(db, { ...settings, ...invalid }), { status: 400 });
  }
});

test('credit events use the configured rule, deduplicate sources and enforce daily limits', async () => {
  const { db, account } = fixture();
  await saveCreditSettings(db, {
    initial: 103, maximum: 105, threshold: 60,
    rules: [rule('TECH_REJECT_TASK', -7), rule('USER_5_STAR_REVIEW', 6, 2)],
  });
  const change = (event, source) => applyTechnicianCredit(db, { technicianId: 7, event, source });
  assert.equal(await change('TECH_REJECT_TASK', 'reject-1'), 96);
  assert.equal(await change('TECH_REJECT_TASK', 'reject-1'), 96);
  assert.equal(await change('USER_5_STAR_REVIEW', 'review-1'), 102);
  assert.equal(await change('USER_5_STAR_REVIEW', 'review-2'), 105);
  assert.equal(await change('USER_5_STAR_REVIEW', 'review-3'), 105);
  assert.equal(account.profile.name, 'Technician');
  const credit = await readTechnicianCredit(db, 7);
  assert.deepEqual(credit.entries.map((row) => row.delta), [-7, 6, 3]);
  assert.equal(credit.added, 9);
  assert.equal(credit.deducted, -7);
});

test('manual adjustment records the operator, reason and actual clamped change', async () => {
  const { db } = fixture();
  const change = { technicianId: 7, event: 'MANUAL', source: '', actor: 'operator', points: -150 };
  await assert.rejects(applyTechnicianCredit(db, { ...change, reason: '' }), { status: 400 });
  assert.equal(await applyTechnicianCredit(db, {
    ...change, reason: 'Verified incident', orderNo: 'HF-123',
  }), 0);
  const { entries } = await readTechnicianCredit(db, 7);
  assert.equal(entries.length, 1);
  const { actor, delta, reason, orderNo } = entries[0];
  assert.deepEqual({ actor, delta, reason, orderNo }, {
    actor: 'operator', delta: -100, reason: 'Verified incident', orderNo: 'HF-123',
  });
});
