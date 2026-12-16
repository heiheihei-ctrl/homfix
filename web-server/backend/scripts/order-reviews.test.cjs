const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileCatalogService } = require('../dist/mobile/mobile-catalog.service');
const { MobileAuthService } = require('../dist/mobile/mobile-auth.service');
const { MobileWorkerService } = require('../dist/mobile/mobile-worker.service');
const { personReview, reviewTargets } = require('../dist/mobile/order-reviews');

test('order reviews separate the service, each worker and the designer', async () => {
  let order = {
    id: 8, orderNo: 'HF-8', customerId: 'customer', customerName: 'Private customer',
    status: 'COMPLETED', amount: 100, createdAt: new Date(), updatedAt: new Date(),
    technicianId: 21, technicianName: 'Technician',
    mobileData: { type: 'renovation', state: 'completed', serviceId: '1',
      reviewDesigner: { id: 22, name: 'Designer' } },
    taskData: { phase: 'construction', constructionAssignments: {
      21: { assigneeId: 21, assigneeName: 'Technician', status: 'waiting_confirm' },
      23: { assigneeId: 23, assigneeName: 'Previous technician', status: 'rejected' },
    } },
  };
  const prisma = {
    $transaction: async (run) => run(prisma),
    $queryRaw: async () => [],
    order: {
      findFirst: async ({ where }) => where.customerId === order.customerId ? structuredClone(order) : null,
      findMany: async () => [structuredClone(order)],
      update: async ({ data }) => structuredClone(order = { ...order, ...data }),
    },
    serviceItem: { findUnique: async () => null },
    technician: { findUnique: async () => null, updateMany: async () => ({ count: 1 }) },
    businessCenter: { findFirst: async () => null },
  };
  const service = new MobileOrdersService(prisma);
  const account = { id: 'customer' };
  const stars = (rating, comment) => ({ rating, comment, tags: [] });
  const review = {
    service: stars(5, 'Overall service'), anonymous: true,
    people: { 21: stars(3, 'Technical work'), 22: stars(4, 'Design work') },
  };
  assert.deepEqual(reviewTargets(order).map(({ id }) => id), [21, 22]);
  await assert.rejects(service.review(account, 'HF-8', {
    ...review, people: { ...review.people, 23: stars(5, 'Unassigned') },
  }), { status: 400 });
  await assert.rejects(service.review({ id: 'other' }, 'HF-8', review), { status: 404 });
  await service.review(account, 'HF-8', review);
  assert.equal(personReview(order.mobileData, 21, true).rating, 3);
  assert.equal(personReview(order.mobileData, 22, false).rating, 4);
  await assert.rejects(service.review(account, 'HF-8', review), { status: 409 });

  const catalog = new MobileCatalogService(prisma);
  catalog.service = async () => ({ id: '1' });
  const publicReviews = await catalog.reviews('1');
  assert.equal(publicReviews.length, 1);
  assert.equal(publicReviews[0].rating, 5);
  assert.equal(publicReviews[0].comment.en, 'Overall service');
  assert.equal(publicReviews[0].author, '');
  assert.equal(JSON.stringify(publicReviews).includes('Design work'), false);
  assert.equal(JSON.stringify(publicReviews).includes('Technical work'), false);
});

test('worker profile and session match the personal reviews list even with an outdated account score', async () => {
  const account = {
    id: 'worker', kind: 'worker', technicianId: 21,
    phone: '60123456789',
    profile: { phone: 'old', skills: [], stats: { avgRating: 0, completed: 7 } },
  };
  const orders = [
    { technicianId: 21, mobileData: { rating: 5, reviewBundle: { people: { 21: { rating: 3 }, 22: { rating: 5 } } } } },
    { technicianId: 22, mobileData: { reviewBundle: { people: { 21: { rating: 4 } } } } },
    { technicianId: 21, mobileData: { rating: 4 } },
    { technicianId: 21, mobileData: { rating: 5, reviewBundle: { people: { 22: { rating: 5 } } } } },
    { technicianId: 21, mobileData: {} },
  ].map((order, id) => ({ ...order, id, updatedAt: new Date() }));
  const prisma = {
    technician: { findUnique: async () => ({ role: 'TECHNICIAN', rating: 0, skills: ['repair'] }) },
    managementRecord: { findUnique: async () => null, findMany: async () => [] },
    serviceItem: { findMany: async () => [] },
    payment: { groupBy: async () => [] },
    order: { findMany: async ({ where }) => {
      assert.equal(where.status, 'COMPLETED');
      if (!where.OR) return []; // No earnings in this fixture.
      assert.equal(where.OR[0].technicianId, account.technicianId);
      assert.deepEqual(where.OR[1].mobileData.path, ['reviewBundle', 'people', '21', 'rating']);
      return orders;
    } },
  };
  const worker = new MobileWorkerService(prisma);
  const auth = new MobileAuthService(prisma, { signAsync: async () => 'token' });
  assert.deepEqual((await worker.ratings(account)).items.map((item) => item.stars), [3, 4, 4]);
  const profile = await worker.profile(account);
  const session = (await auth.session(account)).worker;
  assert.deepEqual(profile.stats, { avgRating: 3.7, completed: 7 });
  assert.equal(session.stats.avgRating, 3.7);
  for (const view of [profile, session]) {
    assert.equal(view.phone, account.phone);
    assert.equal(view.skills[0].en, 'repair');
  }
  let taskReadFinished = false;
  worker.listTaskViews = async () => {
    await Promise.resolve();
    taskReadFinished = true;
    return [];
  };
  worker.grab = async () => {
    assert.equal(taskReadFinished, true);
    return [];
  };
  const board = await worker.workboard(account);
  assert.equal(board.stats.avgRating, 3.7);
  assert.equal(board.worker.stats.avgRating, 3.7);
  orders.length = 0;
  account.profile.stats.avgRating = 5;
  assert.equal((await worker.profile(account)).stats.avgRating, 0);
});
