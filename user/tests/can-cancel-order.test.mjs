import assert from 'node:assert/strict';
import test from 'node:test';

import { canCancelOrder } from '../src/lib/can-cancel-order.ts';

test('self cancellation is limited to pre-visit orders', () => {
  const pending = { status: 'PENDING', state: 'repair_pending' };
  const assigned = { status: 'PROCESSING', state: 'repair_dispatched' };
  assert.equal(canCancelOrder(pending), true);
  assert.equal(canCancelOrder(assigned), true);
  for (const state of ['construction', 'repair_quote', 'pay_first', 'repairing', 'repair_acceptance',
    'acceptance', 'after_sale', 'completed', 'refund_pending', 'cancelled']) {
    assert.equal(canCancelOrder({ ...assigned, state }), false, state);
  }
  for (const update of [
    { checkInTime: 'now' }, { surveyCheckinAt: 'now' }, { acceptedAt: 'now' },
    { contractSigned: true }, { cancellationFeePending: true }, { unableReview: { status: 'pending' } },
    { status: 'COMPLETED' }, { status: 'CANCELLED' },
  ]) {
    assert.equal(canCancelOrder({ ...assigned, ...update }), false, JSON.stringify(update));
  }
});
