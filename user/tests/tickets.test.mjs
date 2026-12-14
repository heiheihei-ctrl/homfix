import assert from 'node:assert/strict';
import test from 'node:test';

import { ticketProgress } from '../src/lib/tickets.ts';

test('the technician submission waits for customer acceptance before closing', () => {
  for (const [status, reworkStatus, label, index] of [
    ['PROCESSING', 'SCHEDULED', 'scheduled', 2],
    ['PROCESSING', 'IN_PROGRESS', 'repairing', 2],
    ['PROCESSING', 'COMPLETED', 'acceptance', 3],
    ['RESOLVED', 'COMPLETED', 'done', 4],
  ]) {
    const claim = { status, decision: 'REWORK', reworkStatus };
    assert.deepEqual(ticketProgress(claim), { label: 'tickets.' + label, index });
  }
});
