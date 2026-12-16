const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ManagementService } = require('../dist/management/management.service');

function listCredentials(...records) {
  const rows = records.map((data, i) => ({
    id: String(i), data, photoCount: 1, createdAt: new Date(100 - i), updatedAt: new Date(i),
  }));
  return new ManagementService({ $queryRaw: async () => rows }).list('worker-credentials', true);
}

test('insurance shows the latest identity of the same technician and keeps sensitive numbers masked', async () => {
  const policy = { kind: 'insurance', technicianId: '7', technicianName: 'Sam', policyNo: 'TEST1234', status: 'PENDING' };
  const identity = { kind: 'real-name', technicianId: 7, technicianName: 'Sam', status: 'APPROVED', idType: 'passport' };
  const { items, total } = await listCredentials(
    policy,
    { ...identity, name: 'Previous', idNumber: 'OLD1234' },
    { ...identity, name: 'Sam Lee', idNumber: 'TEST0088' },
    { ...identity, technicianId: 8, name: 'Sam Tan', idNumber: 'TEST9999' },
  );
  assert.equal(total, 4);
  assert.equal(items[0].name, 'Sam Lee');
  assert.equal(items[0].idNumber, '****0088');
  assert.equal(items[0].idType, 'passport');
  assert.equal(items[0].policyNo, '****1234');
  assert.equal(items[0].status, 'PENDING');
  assert.equal(items[1].idNumber, '****1234');
});

test('insurance never borrows identity details by display name or missing technician ID', async () => {
  const policy = { kind: 'insurance', technicianName: 'Sam' };
  const identity = { kind: 'real-name', technicianName: 'Sam', name: 'Sam Lee', idNumber: 'TEST0088' };
  const { items } = await listCredentials(
    policy, { ...policy, technicianId: 9 }, { ...policy, technicianId: [7] },
    identity, { ...identity, technicianId: 7 },
  );
  for (const item of items.slice(0, 3)) {
    assert.equal(item.name, undefined);
    assert.equal(item.idNumber, undefined);
  }
});
