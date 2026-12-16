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
    [
      'PETRONAS Twin Towers, Kuala Lumpur City Centre, 50088, Kuala Lumpur, Kuala Lumpur',
      'PETRONAS Twin Towers, Kuala Lumpur City****',
    ],
    [
      'Unit 8-1, PETRONAS Twin Towers, Kuala Lumpur City Centre, 50088, Kuala Lumpur',
      'PETRONAS Twin Towers, Kuala Lumpur City****',
    ],
    ['B-12-3, Mid Valley Megamall, 59200, Kuala Lumpur', 'Mid Valley Mega****'],
    ['Suria KLCC, Level 12, 50088, Kuala Lumpur', 'Suria****'],
    ['KLCC, 50088, Kuala Lumpur', 'KL****'],
    ['Unit 18, Block B, 50088, Kuala Lumpur', '****'],
    ['Tower A, Suria KLCC, 50088, Kuala Lumpur', 'Suria****'],
    ['0123456789', '****'],
    ['东方河套科技大厦 1802室', '****'],
    ['', '****'],
  ]) {
    assert.equal(streetPreview(input), expected);
    assert.equal(streetPreview(expected), expected);
  }
});
