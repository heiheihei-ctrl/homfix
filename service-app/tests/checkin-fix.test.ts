import assert from 'node:assert/strict';
import test from 'node:test';

import {
  preciseFix,
  PROVIDER_SWITCH_MS,
  waitForCheckinFix,
} from '../src/lib/device/checkin-fix.ts';

const coords = { latitude: 3.1579, longitude: 101.7116, accuracy: 20 };
type Watch = Parameters<typeof waitForCheckinFix>[0];

function request() {
  let callbacks!: Parameters<Watch>;
  let stopped = 0;
  const controller = new AbortController();
  const result = waitForCheckinFix((...args) => {
    callbacks = args;
    return () => {
      stopped += 1;
    };
  }, controller.signal);
  const [position, issue, ready] = callbacks;
  return { position, issue, ready, result, controller, stops: () => stopped };
}

test('first check-in survives permission delay, temporary failure and provider fallback', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const checkin = request();
  t.mock.timers.tick(30_000);
  checkin.ready();
  checkin.issue('noFix');
  checkin.position({ coords: { ...coords, accuracy: 110 }, timestamp: Date.now() });
  t.mock.timers.tick(PROVIDER_SWITCH_MS + 1_000);
  assert.equal(checkin.stops(), 0);
  checkin.position({ coords, timestamp: Date.now() });
  assert.deepEqual(await checkin.result, { location: coords });
  t.mock.timers.tick(30_000);
  assert.equal(checkin.stops(), 1);
});

test('retries cannot keep the check-in waiting indefinitely', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const checkin = request();
  checkin.ready();
  t.mock.timers.tick(18_000);
  checkin.issue('noFix');
  checkin.ready();
  t.mock.timers.tick(7_000);
  assert.deepEqual(await checkin.result, { issue: 'noFix' });
  assert.equal(checkin.stops(), 1);
});

test('only fresh, precise and valid fixes are accepted', () => {
  const timestamp = Date.now();
  assert.deepEqual(preciseFix({ coords, timestamp }), coords);
  assert.equal(preciseFix({ coords, timestamp: timestamp - 16_000 }), null);
  assert.equal(preciseFix({ coords, timestamp: timestamp + 10_000 }), null);
  for (const accuracy of [null, 0, NaN, 101]) {
    assert.equal(preciseFix({ coords: { ...coords, accuracy }, timestamp }), null);
  }
  assert.equal(preciseFix({ coords: { ...coords, latitude: 91 }, timestamp }), null);
});

test('permission and service failures are specific, and closing stops the watcher', async () => {
  for (const issue of [
    'denied',
    'insecure',
    'servicesOff',
    'approximate',
    'deniedSettings',
  ] as const) {
    const checkin = request();
    checkin.issue(issue);
    assert.deepEqual(await checkin.result, { issue });
    assert.equal(checkin.stops(), 1);
  }
  const checkin = request();
  checkin.ready();
  checkin.controller.abort();
  checkin.position({ coords, timestamp: Date.now() });
  assert.deepEqual(await checkin.result, { issue: 'cancelled' });
  assert.equal(checkin.stops(), 1);
});
