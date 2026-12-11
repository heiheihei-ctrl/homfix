const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MobileAutoDispatchService } = require('../dist/mobile/mobile-auto-dispatch.service');

test('auto dispatch matches every required skill, then ranks by distance and rating', async () => {
  const order = {
    id: 18,
    city: 'Shenzhen',
    mobileData: { serviceId: 1, serviceLocation: { latitude: 22.5, longitude: 114 } },
  };
  const workers = [
    { id: 1, name: 'Near but unqualified', skills: ['electrical'], rating: 5 },
    { id: 2, name: 'Further away', skills: ['electrical', 'plumbing'], rating: 5 },
    { id: 3, name: 'Near with lower rating', skills: ['electrical', 'plumbing'], rating: 4 },
    { id: 4, name: 'Near with higher rating', skills: ['electrical', 'plumbing'], rating: 4.8 },
  ];
  const prisma = {
    mobileContent: { findUnique: async () => ({
      value: { bank: 'QA Bank', last4: '1234', encryptedAccount: 'test-record' },
    }) },
    serviceItem: { findUnique: async () => ({ mobileData: { skills: ['electrical', 'plumbing'] } }) },
    technician: { findMany: async () => workers },
    mobileAccount: { findUnique: async ({ where }) => ({ id: 'worker-' + where.technicianId, kind: 'worker', technicianId: where.technicianId }) },
    managementRecord: {
      findUnique: async () => null,
      findMany: async ({ where }) => {
        assert.deepEqual(where.id.in, [2, 3, 4].map((id) => 'worker-dispatch-location-' + id));
        return where.id.in.map((id) => ({
          id,
          data: { latitude: id.endsWith('-2') ? 22.6 : 22.51, longitude: 114 },
        }));
      },
    },
  };
  const service = new MobileAutoDispatchService(prisma, {
    rejectedTask: () => null,
    requireTraining: async () => {},
    assertNotBlacklisted: async () => {},
  });
  let assigned;
  service.claim = async (_order, account) => { assigned = account.technicianId; };
  await service.assign(order, new Date());
  assert.equal(assigned, 4);
});

test('a failed atomic claim does not emit a dispatch message', async () => {
  const updatedAt = new Date('2026-12-11T04:00:00.000Z');
  const cutoff = new Date('2026-12-11T04:05:00.000Z');
  const prisma = {
    $transaction: (callback) => callback({
      order: {
        updateMany: async ({ where }) => {
          assert.equal(where.status, 'PENDING');
          assert.equal(where.technicianId, null);
          assert.deepEqual(where.updatedAt, { equals: updatedAt, lte: cutoff });
          return { count: 0 };
        },
      },
    }),
  };
  const service = new MobileAutoDispatchService(prisma, {});
  await service.claim({ id: 18, updatedAt }, { technicianId: 4 }, 'Worker', cutoff);
});

test('grab listings use the dispatch distance and omit it when the destination has no coordinates', async () => {
  const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
  const order = {
    id: 1, serviceName: 'Repair', category: 'PLUMBING', amount: 40,
    createdAt: new Date(), mobileData: { serviceLocation: { latitude: 22.51, longitude: 114 } },
  };
  const db = {
    technician: { findUniqueOrThrow: async () => ({ id: 1, city: 'QA', status: 'AVAILABLE', skills: [] }) },
    order: { findMany: async () => [order, { ...order, id: 2, mobileData: {} }] },
    serviceItem: { findMany: async () => [] },
    managementRecord: {
      findMany: async () => [],
      findUnique: async () => ({
        module: 'worker-dispatch-location', updatedAt: new Date(),
        data: { latitude: 22.5, longitude: 114 },
      }),
    },
  };
  const jobs = await new MobileWorkerService(db).grab({ technicianId: 1 });
  assert.deepEqual(jobs.map((job) => job.distanceKm), [1.1, null]);
});
