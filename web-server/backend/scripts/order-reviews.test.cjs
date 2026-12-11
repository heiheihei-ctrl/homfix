const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MobileOrdersService } = require('../dist/mobile/mobile-orders.service');
const { MobileCatalogService } = require('../dist/mobile/mobile-catalog.service');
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
    technician: { findUnique: async () => null, update: async () => undefined },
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
