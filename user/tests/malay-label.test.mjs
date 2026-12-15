import assert from 'node:assert/strict';
import test from 'node:test';

import { catalogLabel, malayLabel } from '../src/lib/i18n/malay-label.ts';

test('legacy order titles and technician skills resolve in both customer languages', () => {
  for (const [zh, en, ms] of [
    ['洗衣机维修', 'Washing machine repair', 'Pembaikan mesin basuh'],
    ['桌椅床柜', 'Tables, chairs, beds and cabinets', 'Meja, kerusi, katil dan almari'],
    ['灯具电路', 'Lighting and wiring', 'Lampu dan litar elektrik'],
    ['软装设计', 'Interior styling', 'Hiasan dalaman'],
    ['空间设计', 'Space planning', 'Perancangan ruang'],
    ['搬家', 'Moving', 'Pindah rumah'],
    ['泥水', 'Masonry', 'Kerja batu'],
    ['油漆', 'Painting', 'Mengecat'],
  ]) {
    for (const input of [zh, { zh, en: zh, ms: zh }, { zh, en, ms: en }]) {
      assert.equal(catalogLabel(input, 'en', ''), en);
      assert.equal(catalogLabel(input, 'ms', ''), ms);
    }
  }
  assert.equal(catalogLabel({ zh: '新服务', en: 'New 服务' }, 'en', 'Service'), 'Service');
  assert.equal(catalogLabel('KLCC 业务中心', 'ms', ''), 'Pusat Perkhidmatan KLCC');
});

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
