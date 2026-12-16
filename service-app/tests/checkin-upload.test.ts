import assert from 'node:assert/strict';
import { test } from 'node:test';

import { photoPlan, checkinProgress } from '../src/lib/photo-upload-policy.ts';

test('shrink check-in photos on either axis without upscaling small images or blurring documents', () => {
  assert.deepEqual(photoPlan(4000, 3000, 'checkin').resize, { width: 1280 });
  assert.deepEqual(photoPlan(3000, 4000, 'checkin').resize, { height: 1280 });
  assert.equal(photoPlan(600, 800, 'checkin').resize, undefined);
  const document = photoPlan(3000, 4000);
  assert.deepEqual(document.resize, { height: 1920 });
  assert.equal(document.quality, 0.8);
  assert.ok(photoPlan(3000, 4000, 'checkin').quality < document.quality);
});

test('a pending photo blocks submission, and sending the last byte still waits for the server', () => {
  assert.deepEqual(checkinProgress(true, false), { busy: true, key: 'checkin.preparing' });
  assert.deepEqual(checkinProgress(false, false), { busy: false, key: 'actions.checkin' });
  assert.deepEqual(checkinProgress(false, true), { busy: true, key: 'checkin.uploading' });
  assert.deepEqual(checkinProgress(false, true, 0.999), { busy: true, key: 'checkin.uploadPercent', percent: 99 });
  assert.deepEqual(checkinProgress(false, true, 1), { busy: true, key: 'checkin.saving' });
  assert.deepEqual(checkinProgress(false, false, 1), { busy: false, key: 'actions.checkin' });
});
