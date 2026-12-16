const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MobileCatalogService } = require('../dist/mobile/mobile-catalog.service');

test('renovation lists follow business type and keep same-name repairs separate', async () => {
  const rows = [
    ['RN-KITCHEN', '厨房翻新', 'renovation', 'REPAIR'],
    ['svc-bathroom-renovation', '卫生间翻新', 'house-repair', 'REPAIR'],
    ['svc-kitchen-renovation', '厨房翻新', 'renovation', undefined],
    ['RN-OLD', '旧房翻新', 'furniture', 'RENOVATION'],
    ['AP-WASH', '洗衣机维修', 'repair', 'REPAIR'],
    ['EL-WIRE', '电路检修', 'electrical', 'REPAIR'],
  ].map(([code, name, categoryId, businessType], id) => ({
    id, code, name, categoryId, cities: ['深圳市'], basePrice: 100, mobileData: { businessType },
  }));
  const catalog = new MobileCatalogService({
    serviceItem: { findMany: async () => rows },
    businessCenter: { findMany: async () => [{ id: 1, city: '深圳市' }] },
    managementRecord: { findMany: async () => [] },
    order: { findMany: async () => [] },
  });
  const codes = async categoryId => (await catalog.services({ categoryId })).items.map(row => row.code);
  assert.deepEqual(await codes('renovation'), ['svc-kitchen-renovation', 'RN-OLD']);
  assert.deepEqual(await codes('house-repair'), ['RN-KITCHEN', 'svc-bathroom-renovation']);
  assert.deepEqual(await codes('repair'), ['AP-WASH']);
  assert.deepEqual(await codes('electrical'), ['EL-WIRE']);
});
