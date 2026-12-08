const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ManagementService } = require('../dist/management/management.service');

const moduleName = 'material-categories';
const names = { name: '电气', nameEn: ' Electrical ', nameMs: ' Elektrik ' };
const legacy = { id: 'legacy', module: moduleName, data: { code: 'MC-001', name: '旧分类' }, createdAt: new Date() };
const service = new ManagementService({
  managementRecord: {
    findMany: async ({ where }) => where.id?.not === legacy.id ? [] : [legacy],
    findFirst: async () => legacy,
    create: async ({ data }) => ({ id: 'new', ...data, createdAt: new Date() }),
    update: async ({ data }) => ({ ...legacy, ...data }),
  },
});

test('requires both translations on create and preserves and trims all labels on save', async () => {
  await assert.rejects(service.save({ module: moduleName, data: { code: 'MC-012', name: '电气' } }), { status: 400 });
  await assert.rejects(service.save({ module: moduleName, data: { code: 'MC-012', ...names, nameMs: ' ' } }), { status: 400 });
  await assert.rejects(service.save({ module: moduleName, data: { code: 'MC-012', ...names, nameEn: 'a'.repeat(81) } }), { status: 400 });
  await assert.rejects(service.save({ module: moduleName, data: { code: 'MC-001', ...names } }), { status: 409 });
  const created = await service.save({ module: moduleName, data: { code: ' mc-012 ', ...names } });
  assert.equal(created.code, 'MC-012');
  assert.equal(created.name, '电气');
  assert.equal(created.nameEn, 'Electrical');
  assert.equal(created.nameMs, 'Elektrik');
  const edited = await service.save({ module: moduleName, id: legacy.id, data: { code: 'MC-001', ...names } });
  assert.equal(edited.id, legacy.id);
  assert.equal(edited.nameEn, 'Electrical');
  assert.equal(edited.nameMs, 'Elektrik');
});
