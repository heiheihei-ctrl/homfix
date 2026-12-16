import assert from 'node:assert/strict';
import test from 'node:test';

import {
  bookingStarts, formatBookingDateTime, formatTimeRange, nextBookingStart,
} from '../src/lib/format.ts';

test('three eight-hour booking windows cover a full Malaysia day', () => {
  const starts = bookingStarts(new Date('2026-12-16T05:00:00Z'));
  assert.deepEqual(starts.map(start => new Date(start).toISOString()), [
    '2026-12-15T16:00:00.000Z', '2026-12-16T00:00:00.000Z', '2026-12-16T08:00:00.000Z',
  ]);
  const labels = ['00:00 – 08:00', '08:00 – 16:00', '16:00 – 24:00'];
  starts.forEach((start, index) => {
    assert.equal(formatTimeRange(new Date(start)), labels[index]);
    assert.ok(formatBookingDateTime(new Date(start).toISOString()).endsWith(', ' + labels[index]));
  });
  assert.equal(formatTimeRange('2026-12-16T13:30:00+08:00'), '13:30');
});

test('only future starts are offered, with rollover to midnight after the last start', () => {
  for (const [current, next] of [
    ['2026-12-16T00:00', '2026-12-16T08:00'],
    ['2026-12-16T07:59', '2026-12-16T08:00'],
    ['2026-12-16T08:00', '2026-12-16T16:00'],
    ['2026-12-16T15:59', '2026-12-16T16:00'],
    ['2026-12-16T16:00', '2026-12-17T00:00'],
    ['2026-12-31T23:59', '2027-01-01T00:00'],
  ]) {
    assert.equal(nextBookingStart(Date.parse(current + '+08:00')), Date.parse(next + '+08:00'));
  }
});
