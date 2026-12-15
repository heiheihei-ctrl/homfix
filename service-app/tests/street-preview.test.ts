import assert from 'node:assert/strict';
import test from 'node:test';

import { streetPreview } from '../src/lib/street-preview.ts';

test('unaccepted jobs expose only a street, even for previously masked responses', () => {
  for (const [input, expected] of [
    ['福保街道东方河套科技大厦, 深圳市, 广东省', '福保街道****'],
    ['1201室, 福中三路1号, 深圳市, 广东省', '福中三路****'],
    ['南山区深南大道10000号腾讯大厦', '南山区深南大道****'],
    ['No. 18, Jalan SS21/37, Damansara Utama', 'Jalan SS21/37****'],
    ['Jalan Ampang Unit 8-1, Kuala Lumpur', 'Jalan Ampang****'],
    ['12 Green Road, Apt 103', 'Green Road****'],
    ['东方河套科技大厦 1802室', '****'],
    ['', '****'],
  ]) {
    assert.equal(streetPreview(input), expected);
    assert.equal(streetPreview(expected), expected);
  }
});
