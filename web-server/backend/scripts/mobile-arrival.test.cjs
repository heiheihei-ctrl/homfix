const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readArrival, updateArrival } = require('../dist/mobile/mobile-arrival');

test('arrival shares only recent accurate locations and stops on check-in or opt-out', async () => {
  let record = null;
  const db = {
    managementRecord: {
      findUnique: async () => record,
      upsert: async ({ create }) => { record = { ...create, updatedAt: new Date() }; },
      deleteMany: async () => { record = null; },
    },
  };
  const order = { id: 1, technicianId: 2, status: 'PROCESSING', taskData: { status: 'doing' } };
  const point = { latitude: 3.13, longitude: 101.68 };
  assert.deepEqual(await readArrival(db, order), { active: true, position: null });
  for (const quality of [{ accuracy: 500 }, { accuracy: 25, fixAgeMs: 30_000 }]) {
    assert.deepEqual(await updateArrival({ db, order, body: { ...point, ...quality } }), {
      sharing: false, accepted: false,
    });
  }
  assert.deepEqual(await updateArrival({ db, order, body: { ...point, accuracy: 25 } }), {
    sharing: true, accepted: true,
  });
  assert.deepEqual((await readArrival(db, order)).position, point);
  assert.deepEqual(await readArrival(db, { ...order, taskData: { ...order.taskData, checkin: { at: 'now' } } }), {
    active: false, position: null,
  });
  assert.deepEqual(await readArrival(db, { ...order, technicianId: 3 }), { active: true, position: null });
  const current = record;
  record = { ...current, updatedAt: new Date(Date.now() - 46_000) };
  assert.deepEqual(await readArrival(db, order), { active: true, position: null });
  assert.deepEqual(await updateArrival({ db, order, body: { sharing: false } }), { sharing: false });
  assert.equal(record, null);
});
