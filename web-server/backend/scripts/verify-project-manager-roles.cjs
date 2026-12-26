const assert = require('node:assert/strict');
const { workerIdentity } = require('../dist/technicians/worker-roles.js');

assert.deepEqual(workerIdentity('PROJECT_MANAGER').roles, ['manager']);
assert.deepEqual(workerIdentity('TECHNICIAN_PM').roles, ['tech', 'manager']);
assert.deepEqual(workerIdentity('DESIGNER_PM').roles, ['designer', 'manager']);
assert.deepEqual(workerIdentity('ALL').roles, ['tech', 'designer', 'manager']);
assert.deepEqual(workerIdentity('BOTH').roles, ['tech', 'designer']);
