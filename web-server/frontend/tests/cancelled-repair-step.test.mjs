import assert from 'node:assert/strict';
import test from 'node:test';
import { cancelledRepairStep, firstPaymentReceived } from '../src/pages/orders/cancelled-repair-step.ts';

test('refund of a paid repair stops at construction, not survey', () => {
  const payments = [{ id: 'first', status: 'paid', amount: 43.40 }, { id: 'final', status: 'skipped', amount: 173.60 }];
  const repair = { paidFirst: firstPaymentReceived(payments), confirmed: true, submitted: false };
  assert.equal(cancelledRepairStep(repair), 4);
  assert.equal(cancelledRepairStep({ ...repair, finished: true }), 5);
  assert.equal(cancelledRepairStep({ ...repair, rectification: true }), 6);
});

test('visit fees and skipped payments are not repair deposits', () => {
  const paidFirst = firstPaymentReceived([
    { id: 'cancellation-visit', status: 'paid', amount: 50 },
    { id: 'first', status: 'skipped', amount: 43.40 },
  ]);
  assert.equal(paidFirst, false);
  assert.equal(cancelledRepairStep({ paidFirst }), 1);
  assert.equal(cancelledRepairStep({ paidFirst, submitted: true }), 2);
  assert.equal(cancelledRepairStep({ paidFirst, confirmed: true }), 3);
});
