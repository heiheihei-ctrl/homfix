const assert = require('node:assert/strict');
const { test } = require('node:test');
const { png, savedPhoto, location, serviceLocation } = require('./worker-image-fixture.cjs');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { scheduleRework } = require('../dist/mobile/after-sales-rework');

const worker = { technicianId: 101 };
const rework = 'rework-42-ticket-1';
const before = { action: 'checkin', payload: { photos: [png], location } };
const complete = { action: 'complete', payload: { photos: [png], note: ' Fixed ' } };

function fixture() {
  const claim = {
    status: 'PROCESSING', ticketId: 'ticket-1', technicianId: 101, decision: 'REWORK',
    reworkStatus: 'SCHEDULED', scheduledAt: '2026-12-12T01:00:00.000Z',
    appointmentAt: '2026-12-14T02:00:00.000Z', reason: 'Leak', photos: ['/leak.jpg'],
  };
  const order = {
    id: 42, orderNo: 'QA-42', technicianId: 101, technicianName: 'Lead', status: 'PROCESSING',
    scheduledAt: new Date('2026-12-01'), customerId: 'customer', amount: 90,
    taskData: {
      phase: 'construction',
      constructionAssignments: {
        101: { assigneeName: 'Lead', phase: 'construction', status: 'waiting_confirm' },
        102: { assigneeName: 'Colleague', phase: 'construction', status: 'waiting_confirm' },
      },
    },
    mobileData: {
      serviceLocation,
      type: 'renovation', state: 'after_sale', afterSale: claim, warrantyUntil: '2027-01-01T00:00:00.000Z',
      payments: [{ amount: 90, status: 'paid' }], serviceSplit: { original: true },
      photoWall: { before: ['/original.jpg'] },
    },
  };
  const ticket = { id: claim.ticketId, data: { ...claim, orderNo: order.orderNo, timeline: [] } };
  const account = { id: 'customer', kind: 'customer', state: {} };
  const db = {
    $transaction: async (fn) => fn(db),
    $queryRaw: async () => [],
    serviceItem: { findMany: async () => [] },
    technician: { findUnique: async () => ({ role: 'TECHNICIAN', status: 'AVAILABLE' }) },
    order: {
      findUnique: async ({ where }) => where.id === 42 ? structuredClone(order) : null,
      findMany: async () => [structuredClone(order)],
      update: async ({ data }) => {
        assert.deepEqual(Object.keys(data), ['mobileData']);
        return structuredClone(Object.assign(order, data));
      },
    },
    managementRecord: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, { id: ticket.id, module: 'after-sales' });
        return structuredClone(ticket);
      },
      update: async ({ data }) => Object.assign(ticket, data),
      create: async () => ({}),
    },
    mobileAccount: {
      findUnique: async () => structuredClone(account),
      update: async ({ data }) => Object.assign(account, data),
    },
  };
  return { order, ticket, account, db, api: new MobileWorkerService(db) };
}

test('worker history separates warranty visits from cancelled orders', async () => {
  const { order, ticket, db, api } = fixture();
  const cancelled = {
    ...order, id: 43, orderNo: 'QA-43', status: 'CANCELLED',
    mobileData: { type: 'repair', state: 'cancelled' }, taskData: {},
  };
  db.order.findMany = async () => [order, cancelled];
  db.managementRecord.findMany = async () => [{ ...ticket, createdAt: order.scheduledAt }];

  const ids = async (status) => (await api.list(worker, status, 'tech')).items.map((item) => item.id);
  assert.deepEqual(await ids('after_sale'), [rework]);
  assert.deepEqual(await ids('cancelled'), ['43']);
});

test('the appointment notification opens the assigned repair task above older orders', async () => {
  const { order, ticket, db, api } = fixture();
  order.taskData = { status: 'done', phase: 'construction', checkin: { at: '2026-11-01' } };
  order.mobileData.type = 'repair';
  const technician = { id: 'worker', kind: 'worker', state: {} };
  db.mobileAccount.findUnique = async () => structuredClone(technician);
  db.mobileAccount.update = async ({ data }) => Object.assign(technician, data);
  for (const claim of [order.mobileData.afterSale, ticket.data]) {
    claim.reworkStatus = 'AWAITING_APPOINTMENT';
    delete claim.appointmentAt;
    delete claim.scheduledAt;
  }
  const appointmentAt = new Date(Date.now() + 86400000);
  appointmentAt.setUTCHours(1, 0, 0, 0);
  order.mobileData.warrantyUntil = new Date(appointmentAt.getTime() + 86400000).toISOString();
  order.scheduledAt = new Date(Date.now() - 86400000 * 7);
  const other = { ...order, id: 43, orderNo: 'QA-43', scheduledAt: new Date(), mobileData: { type: 'repair' } };
  db.order.findMany = async () => [other, order];
  await scheduleRework(db, order, order.mobileData, { ticketId: ticket.id, appointmentAt: appointmentAt.toISOString() });
  const [notice] = technician.state.notifications;
  const [first] = (await api.list(worker, undefined, 'tech')).items;
  assert.equal(first.id, notice.params.taskId);
  const visit = await api.taskDetail(worker, notice.params.taskId);
  assert.equal(visit.scheduledAt, appointmentAt.toISOString());
  assert.equal(visit.checkin, undefined);
  assert.equal(visit.status, 'doing');
  assert.equal((await api.action(worker, visit.id, before)).checkin.photoCount, 1);
});

test('only members of the original construction team receive a scheduled visit', async () => {
  const { api, order } = fixture();
  order.mobileData.afterSale.reworkStatus = 'AWAITING_APPOINTMENT';
  assert.equal((await api.list(worker, 'doing')).total, 0);
  await assert.rejects(api.taskDetail(worker, rework), { status: 404 });
  order.mobileData.afterSale.reworkStatus = 'SCHEDULED';
  assert.equal((await api.list(worker, 'doing', 'designer')).total, 0);
  assert.equal((await api.list({ technicianId: 102 }, 'doing', 'tech')).total, 1);
  const [visit] = (await api.list(worker, 'doing', 'tech')).items;
  assert.equal(visit.id, rework);
  assert.equal(visit.scheduledAt, order.mobileData.afterSale.appointmentAt);
  assert.equal(visit.warrantyRework, true);
  assert.equal(visit.acceptanceIssue.reason, 'Leak');
  assert.deepEqual(visit.acceptanceIssue.photos, ['/leak.jpg']);
  assert.equal((await api.taskDetail(worker, '42')).status, 'done');
  assert.equal((await api.taskDetail({ technicianId: 102 }, rework)).id, rework);
  await assert.rejects(api.taskDetail({ technicianId: 999 }, rework), { status: 404 });
  await assert.rejects(api.action({ technicianId: 999 }, rework, before), { status: 409 });
  await assert.rejects(api.action(worker, 'rework-42-ticket-0', before), { status: 404 });
  await assert.rejects(api.action(worker, '42', before), { status: 409 });
  await assert.rejects(api.action(worker, rework, { action: 'addition' }), { status: 409 });
});

test('warranty check-in needs a photo but no location or approval', async () => {
  const { api, order, ticket } = fixture();
  await assert.rejects(api.action(worker, rework, { action: 'checkin', payload: { photos: ['  '] } }), { status: 400 });
  const visit = { action: 'checkin', payload: { photos: [png] } };
  const checked = await api.action(worker, rework, visit);
  const evidence = ticket.data.reworkVisits[101].reworkCheckin;
  assert.equal(checked.checkin.at, evidence.at);
  assert.equal(evidence.location, undefined);
  savedPhoto(evidence.photos);
  assert.deepEqual(order.mobileData.afterSale.reworkVisits[101].reworkCheckin, evidence);
  await assert.rejects(api.action(worker, rework, visit), { status: 409 });
});

test('a legacy GPS approval is consumed on check-in and never replaces the photo', async () => {
  const { api, order, ticket } = fixture();
  order.mobileData.checkinApprovals = {
    101: { taskId: rework, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() },
  };
  await assert.rejects(api.action(worker, rework, { action: 'checkin' }), { status: 400 });
  await api.action(worker, rework, { action: 'checkin', payload: { photos: [png] } });
  assert.equal(order.mobileData.checkinApprovals[101], undefined);
  assert.equal(ticket.data.reworkVisits[101].reworkCheckin.location, undefined);
  assert.equal(ticket.data.reworkVisits[101].reworkCheckin.photos.length, 1);
});

test('warranty evidence is separate from the completed job and leaves the claim pending customer confirmation', async () => {
  const { api, order, ticket, account } = fixture();
  delete order.mobileData.serviceLocation;
  delete order.taskData.constructionAssignments[102];
  const original = structuredClone(order);
  await assert.rejects(api.action(worker, rework, complete), { status: 409 });
  await assert.rejects(api.action(worker, rework, { action: 'checkin', payload: { location } }), { status: 400 });
  const checked = await api.action(worker, rework, before);
  assert.equal(checked.checkin.photoCount, 1);
  assert.deepEqual(ticket.data.reworkVisits[101].reworkCheckin.location, location);
  assert.deepEqual(order.mobileData.afterSale.reworkVisits[101].reworkCheckin.location, location);
  assert.equal(order.mobileData.afterSale.reworkCheckin.location, undefined);
  assert.equal(ticket.data.reworkStatus, 'IN_PROGRESS');
  await assert.rejects(api.action(worker, rework, before), { status: 409 });
  await assert.rejects(api.action(worker, rework, { action: 'complete' }), { status: 400 });
  const submitted = await api.action(worker, rework, complete);
  assert.equal(submitted.status, 'waiting_confirm');
  assert.equal(order.mobileData.afterSale.reworkStatus, 'COMPLETED');
  assert.equal(ticket.data.reworkCompletion.note, 'Fixed');
  assert.equal(ticket.data.timeline.length, 2);
  assert.equal(ticket.data.status, 'PROCESSING');
  assert.equal(order.status, 'PROCESSING');
  assert.equal(order.mobileData.state, 'after_sale');
  assert.equal(account.state.notifications[0].code, 'rework_completed');
  assert.notEqual(savedPhoto(submitted.photos.before), savedPhoto(submitted.photos.after));
  assert.deepEqual(submitted.photos.before, checked.photos.before);
  assert.deepEqual(submitted.photos.after, ticket.data.reworkCompletion.photos);
  assert.deepEqual(order.taskData, original.taskData);
  for (const key of ['photoWall', 'payments', 'serviceSplit']) {
    assert.deepEqual(order.mobileData[key], original.mobileData[key]);
  }
  await assert.rejects(api.action(worker, rework, complete), { status: 409 });
  assert.equal(account.state.notifications.length, 1);
});

test('all three technicians receive visits and submit independent evidence before acceptance', async () => {
  const { db, api, order, ticket, account } = fixture();
  order.taskData.constructionAssignments[103] = { assigneeName: 'Third', phase: 'construction', status: 'waiting_confirm' };
  order.taskData.constructionAssignments[104] = { assigneeName: 'Rejected', phase: 'construction', status: 'rejected' };
  const ids = [101, 102, 103];
  const users = new Map(ids.map(id => [String(id), { id: String(id), kind: 'worker', state: {} }]));
  users.set('customer', account);
  db.mobileAccount.findUnique = async ({ where }) => structuredClone(users.get(String(where.technicianId ?? where.id)));
  db.mobileAccount.update = async ({ where, data }) => Object.assign(users.get(where.id), data);
  for (const claim of [order.mobileData.afterSale, ticket.data]) {
    claim.reworkStatus = 'AWAITING_APPOINTMENT';
    delete claim.appointmentAt;
  }
  const appointment = new Date(Date.now() + 86400000);
  appointment.setUTCHours(1, 0, 0, 0);
  order.mobileData.warrantyUntil = new Date(+appointment + 86400000).toISOString();
  await scheduleRework(db, order, order.mobileData, { ticketId: ticket.id, appointmentAt: appointment.toISOString() });
  assert.deepEqual(ticket.data.technicianIds, ids);
  const evidence = [];
  for (const technicianId of ids) {
    assert.equal(users.get(String(technicianId)).state.notifications[0].params.taskId, rework);
    const actor = { technicianId };
    assert.equal((await api.taskDetail(actor, rework)).checkin, undefined);
    await assert.rejects(api.action(actor, rework, complete), { status: 409 });
    const point = technicianId === 101 ? location : technicianId === 102 ? null : { ...location, accuracy: 200 };
    await api.action(actor, rework, { action: 'checkin', payload: { photos: [png], location: point } });
    assert.deepEqual(ticket.data.reworkVisits[technicianId].reworkCheckin.location, technicianId === 101 ? location : undefined);
    const result = await api.action(actor, rework, { action: 'complete', payload: { photos: [png] } });
    assert.equal(result.status, 'waiting_confirm');
    evidence.push(savedPhoto(result.photos.after));
    if (technicianId !== 103) {
      assert.equal(ticket.data.reworkStatus, 'IN_PROGRESS');
      assert.equal(account.state.notifications, undefined);
    }
  }
  assert.equal(ticket.data.reworkStatus, 'COMPLETED');
  assert.equal(new Set(evidence).size, 3);
  assert.deepEqual(ticket.data.reworkCompletion.photos, evidence);
  assert.equal(account.state.notifications.length, 1);
  assert.deepEqual((await api.taskDetail(worker, rework)).photos.after, [evidence[0]]);
});

test('cancelled, resolved and superseded claims cannot be acted on', async () => {
  for (const status of ['CANCELLED', 'RESOLVED']) {
    const { api, order } = fixture();
    order.mobileData.afterSale.status = status;
    order.mobileData.state = 'completed';
    order.status = 'COMPLETED';
    const closed = await api.taskDetail(worker, rework);
    assert.equal(closed.status, status === 'CANCELLED' ? 'cancelled' : 'done');
    await assert.rejects(api.action(worker, rework, before), { status: 409 });
  }
  const { api, ticket } = fixture();
  ticket.data.status = 'DONE';
  await assert.rejects(api.action(worker, rework, before), { status: 409 });
});
