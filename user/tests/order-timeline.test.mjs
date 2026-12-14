import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { newestOrderLogs, orderTimelineEntry } from '../src/lib/order-timeline.ts';

const languages = ['zh', 'zh-TW', 'en', 'ms'];
const customerActions = [
  'submitted', 'reschedule', 'approve_quote', 'quote_auto_confirmed', 'sign_contract', 'accept_work',
  'reject_work', 'confirm_design', 'confirm_selected_materials', 'confirm_material', 'approve_addition',
  'reject_addition', 'request_after_sale', 'schedule_after_sale', 'cancel_after_sale', 'resolve_after_sale',
  'decline_repair', 'cancel', 'pay', 'unable_approved', 'unable_rejected', 'payment_received',
];
const currentEvents = [
  'worker_accepted', 'worker_arrived', 'worker_quote', 'quote_approved', 'quote_auto_confirmed',
  'repair_paid', 'repair_part_paid', 'addition_requested', 'addition_paid', 'worker_finished',
  'work_rejected', 'final_paid', 'order_paid',
];
const makeLog = (text, fields = {}) => ({
  id: text, time: '2026-12-12T15:30:00+08:00', text: { en: text, ms: text, zh: text }, type: 'info', ...fields,
});
const localize = (value) =>
  typeof value === 'string' ? value : value?.en ?? '';
const money = (amount) => `RM ${amount.toFixed(2)}`;

function translator(language) {
  const dictionary = JSON.parse(readFileSync(new URL(`../src/locales/${language}.json`, import.meta.url), 'utf8'));
  return (key, args) => {
    const value = key.split('.').reduce((node, part) => node?.[part], dictionary);
    return String(value ?? args.defaultValue ?? key).replace(/{{(\w+)}}/g, (_, token) => args[token] ?? '');
  };
}

test('all customer actions and current timeline events have labels in each supported locale', () => {
  for (const language of languages) {
    const t = translator(language);
    for (const code of [...customerActions, ...currentEvents]) {
      const { label, dot } = orderTimelineEntry(makeLog(code, { code, amount: 101.5, name: 'Wang' }), t, localize, money);
      assert.equal(dot, 'bg-ink-400', code);
      assert.notEqual(label, code, `${language} ${code}`);
      assert.notEqual(label, t('orderDetail.logs.unknown', {}), `${language} ${code}`);
      assert.ok(!label.startsWith('orderDetail.'), `${language} ${code}`);
    }
  }
});

test('customer history shows the latest event first without changing cached order data', () => {
  const accepted = makeLog('worker_accepted', { time: '2026-12-12T14:55:00+08:00' });
  const finished = makeLog('worker_finished', { time: '2026-12-12T07:28:00Z', type: 'success' });
  const rejected = makeLog('work_rejected', { type: 'warning' });
  const expected = [rejected, finished, accepted];
  for (const logs of [[accepted, finished, rejected], [finished, accepted, rejected], expected]) {
    assert.deepEqual(newestOrderLogs(Object.freeze(logs)), expected);
  }
});

test('legacy and structured rejection messages share the same gray history marker', () => {
  const t = translator('zh');
  const entry = (log) => orderTimelineEntry(log, t, localize, money);
  const legacy = entry(makeLog('reject_work'));
  assert.deepEqual(legacy, entry(makeLog('work_rejected', { code: 'work_rejected', type: 'warning' })));
  assert.match(legacy.label, /验收未通过/);
  assert.equal(legacy.dot, 'bg-ink-400');
  assert.equal(entry(makeLog('Payment received (HF-123)', { type: 'success' })).dot, 'bg-ink-400');
});

test('unknown codes use a localized fallback and readable notes stay visible', () => {
  const t = translator('zh');
  assert.equal(orderTimelineEntry(makeLog('future_action'), t, localize, money).label, '订单进度已更新');
  assert.equal(orderTimelineEntry(makeLog('技师已上门返工'), t, localize, money).label, '技师已上门返工。');
});
