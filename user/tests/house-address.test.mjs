import assert from 'node:assert/strict';
import test from 'node:test';

import { fixedHouseCity, malaysiaRegions } from '../src/lib/house-address.ts';

test('Kuala Lumpur uses the booking city for new and legacy addresses', () => {
  for (const state of ['Kuala Lumpur', 'WP Kuala Lumpur', 'Wilayah Persekutuan Kuala Lumpur', '吉隆坡']) {
    assert.equal(fixedHouseCity('MY', state), 'Kuala Lumpur');
  }
});

test('other Malaysian regions keep city input and existing country rules still apply', () => {
  for (const state of ['', ...malaysiaRegions.filter((name) => name !== 'Kuala Lumpur')]) {
    assert.equal(fixedHouseCity('MY', state), undefined, state);
  }
  assert.equal(fixedHouseCity('CN', '广东省'), undefined);
  assert.equal(fixedHouseCity('SG', ''), 'Singapore');
});
