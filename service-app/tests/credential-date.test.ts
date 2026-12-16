import assert from 'node:assert/strict';
import test from 'node:test';

import { displayExpiryDate, normalizeExpiryDate, readExpiryDate } from '../src/lib/credential-date.ts';

test('certificate and insurance expiry dates normalize before submission and display', () => {
  for (const date of ['2029-09-09', '2029-9-9', ' 2029/9/9 ', '2029.09.09', '20290909', '2029年9月9日']) {
    assert.equal(normalizeExpiryDate(date), '2029-09-09');
    assert.equal(displayExpiryDate(date), '2029/09/09');
  }
});

test('calendar dates do not shift when editing or displaying a timestamp', () => {
  const stamp = '2028-02-29T23:00:00-08:00';
  assert.equal(readExpiryDate(stamp), '2028-02-29');
  assert.equal(displayExpiryDate(stamp), '2028/02/29');
  assert.equal(displayExpiryDate('2199-12-31'), '2199/12/31');
});

test('missing dates stay empty, legacy text remains visible, and invalid input is rejected', () => {
  assert.equal(displayExpiryDate(), '');
  assert.equal(displayExpiryDate('   '), '');
  assert.equal(displayExpiryDate('31/12/2029'), '31/12/2029');
  for (const date of ['2029-02-29', '2029-13-01', '2029-04-31', '20290001', 'not a date']) {
    assert.equal(normalizeExpiryDate(date), '');
  }
});
