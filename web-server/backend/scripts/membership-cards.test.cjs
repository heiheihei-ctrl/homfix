const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MembershipCardsService } = require('../dist/management/membership-cards.service');

const input = {
  names: { zh: '维修年卡', en: 'Annual repair card' }, kind: 'annual', published: true,
  validityDays: 365, totalUses: 12, priceCents: 29900, listPriceCents: 39900,
  stock: 100, purchaseLimit: 1, services: [{ serviceId: 7, uses: 2 }],
};
const service = new MembershipCardsService({
  serviceItem: {
    count: async ({ where }) => where.id.in.filter(id => id === 7).length,
    findMany: async () => [{ id: 7, name: '空调清洗', cities: [], category: 'AIRCON', durationMin: 60, mobileData: { localizedContent: { name: { en: 'AC cleaning' } } } }],
  },
  membershipCard: {
    create: async ({ data }) => data,
    findMany: async ({ where }) => [
      { id: 1, ...input },
      { id: 2, ...input, published: false },
      { id: 3, ...input, services: [{ serviceId: 99, uses: 1 }] },
    ].filter(card => !where?.published || card.published),
    deleteMany: async ({ where }) => ({ count: where.id === 2 && where.published === false ? 1 : 0 }),
  },
});

test('save validates service scope, usage and RM cents', async () => {
  assert.equal((await service.save(input)).priceCents, 29900);
  await assert.rejects(service.save({ ...input, services: [] }), /至少添加/);
  await assert.rejects(service.save({ ...input, services: [{ serviceId: 99, uses: 1 }] }), /已停用或不存在/);
  await assert.rejects(service.save({ ...input, services: [{ serviceId: 7, uses: 13 }] }), /消耗次数/);
  await assert.rejects(service.save({ ...input, services: [...input.services, ...input.services] }), /不能重复/);
  await assert.rejects(service.save({ ...input, priceCents: 299.01 }), /售价/);
  assert.deepEqual((await service.save({ ...input, published: false, services: [] })).services, []);
});

test('customer catalog exposes only published cards with an eligible service and localizes the view', async () => {
  const [card] = await service.list(true, 'en-MY');
  assert.deepEqual((await service.list(true)).map(({ id }) => id), [1]);
  assert.equal(card.name, 'Annual repair card');
  assert.equal(card.services[0].name, 'AC cleaning');
  assert.equal(card.services[0].category, 'AIRCON');
  assert.equal(card.services[0].durationMin, 60);
  assert.equal(card.stock, undefined);
  assert.equal((await service.list(true, 'ms'))[0].name, '维修年卡');
  assert.equal((await service.list()).length, 3);
});

test('published cards cannot be deleted', async () => {
  await assert.rejects(service.remove(1), /只能删除已下架/);
  assert.deepEqual(await service.remove(2), { id: 2 });
});
