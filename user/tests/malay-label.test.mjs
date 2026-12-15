import assert from 'node:assert/strict';
import test from 'node:test';

import { malayLabel } from '../src/lib/i18n/malay-label.ts';

test('catalog labels recover missing and mixed translations', () => {
  for (const [zh, expected] of [
    ['电路检修', 'Pemeriksaan dan pembaikan litar elektrik'],
    ['空调安装', 'Pemasangan penghawa dingin'],
  ]) {
    for (const ms of [undefined, ' ', zh, 'Servis ' + zh]) {
      assert.equal(malayLabel({ zh, ms, en: 'Service' }, ''), expected);
    }
    assert.equal(malayLabel({ zh, ms: 'Servis khas' }, ''), 'Servis khas');
  }
});

test('city and membership support legacy and current responses', () => {
  assert.equal(malayLabel('深圳市', ''), 'Shenzhen');
  assert.equal(malayLabel('未知城市', ''), '');
  assert.equal(malayLabel({ ms: 'Member' }, ''), 'Ahli');
  assert.equal(malayLabel({ ms: 'Ahli' }, ''), 'Ahli');
  assert.equal(malayLabel({ ms: 'Homfix Plus' }, ''), 'Homfix Plus');
});

test('unknown labels never fall back to Chinese', () => {
  assert.equal(malayLabel({ ms: '新项目', en: 'New service' }, ''), 'New service');
  assert.equal(malayLabel({ zh: '新项目', en: 'New 项目' }, 'Perkhidmatan'), 'Perkhidmatan');
});
