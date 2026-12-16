import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { notificationCode } from '../src/lib/notification-code.ts';

const code = 'construction_completed';
const title = { zh: '整改已完成，待重新验收' };
test('completion notifications distinguish both stages even before stage was stored', () => {
  assert.equal(notificationCode({ code, title }), 'rectification_completed');
  assert.equal(notificationCode({ title }), 'rectification_completed');
  assert.equal(notificationCode({ code, title: { zh: '施工已完成，待验收' } }), code);
  assert.equal(notificationCode({ code, params: { stage: 'rectification' } }), 'rectification_completed');
  assert.equal(notificationCode({ code, title, params: { stage: 'construction' } }), code);
  assert.equal(notificationCode({ code: 'rework_completed', title }), 'rework_completed');
});

for (const lang of ['en', 'ms', 'zh', 'zh-TW']) {
  test(lang + ' has localized titles and bodies for customer order notifications', () => {
    const { messages } = JSON.parse(readFileSync(new URL('../src/locales/' + lang + '.json', import.meta.url))).notifications;
    for (const key of ['construction_completed', 'rectification_completed', 'order_submitted', 'payment_success',
      'materials_submitted', 'repair_quote_submitted', 'repair_quote_auto_confirmed', 'unable_visit_fee_due',
      'unable_cancelled', 'addition_submitted', 'design_submitted', 'after_sale_handled', 'after_sale_refunded', 'rework_completed']) {
      for (const field of ['title', 'body']) {
        const value = messages[key]?.[field];
        assert.ok(value, key + '.' + field);
        if (lang === 'en' || lang === 'ms') assert.doesNotMatch(value, /\p{Script=Han}/u);
      }
    }
  });
}
