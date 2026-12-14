import assert from 'node:assert/strict';
import test from 'node:test';

import { taskTimeline, taskTimelineDot } from '../src/lib/task-timeline.ts';
import type { LocalizedText, TaskLog } from '../src/types/index.ts';

const at = (minutes: string) => `2026-12-12T15:${minutes}:00+08:00`;
const text = (en: string): LocalizedText => ({ en });
const log = (action: string, minutes: string): TaskLog => ({
  id: action, at: at(minutes), text: text(action), type: 'info',
});
const translate = (key: string, values?: Record<string, string>) =>
  [key.replace('timelineEvents.', ''), ...Object.values(values ?? {})].join(' ');
const localize = (value: LocalizedText | string | undefined) =>
  (typeof value === 'string' ? value : value?.en) ?? '';

test('repair timeline shows payments, addition details and the reason for each rejected acceptance', () => {
  const events = taskTimeline({
    orderType: 'repair',
    logs: [
      { ...log('accept', '00'), claimed: true }, log('checkin', '05'), log('submit-survey-quote', '15'),
      log('addition', '25'), log('log', '35'), log('complete', '40'),
    ],
    quote: {
      visitFee: 0, laborFee: 101.5, auxFee: 0, urgentFee: 0, laborMin: 0, laborMax: 200,
      materials: [], status: 'confirmed', submittedAt: at('15'), confirmedAt: at('17'),
    },
    additions: [{
      id: 'valve', name: text('更换角阀'), amount: 80, reason: text('损坏'), skillMatched: true,
      status: 'approved', createdAt: at('25'),
    }],
    payments: [
      { id: 'repair', name: text('维修款'), amount: 101.5, paidAt: at('20') },
      { id: 'addition-valve', name: text('增项款'), amount: 80, paidAt: at('30') },
      { id: 'final', name: text('尾款'), amount: 40 },
    ],
    acceptanceRejections: [{ submittedAt: at('50'), reason: '还有漏水' }],
    acceptanceRejectedAt: [at('50')],
  }, translate, localize, (amount) => `RM ${amount}`);

  assert.deepEqual(events.map((entry) => entry.label), [
    'acceptanceRejected 还有漏水', 'awaitingAcceptance', 'workLog', 'additionPaid RM 80',
    'additionSubmitted 更换角阀 RM 80', 'workPaid RM 101.5', 'quoteConfirmed',
    'quoteSubmitted', 'checkin', 'claimed',
  ]);
  assert.equal(events[0]?.type, 'error');
  assert.equal(events[0]?.at, at('50'));
});

test('old rejection codes and later successes get independent colors without duplicate rejection nodes', () => {
  const events = taskTimeline({
    orderType: 'repair', additions: [],
    logs: [log('reject_work', '12'), log('reject_work', '25'), log('accept_work', '50'), log('unknown_api_action', '55')],
    acceptanceRejections: [{ submittedAt: at('25'), reason: '还有漏水' }],
  }, translate, localize, String);
  assert.deepEqual(events.map((e) => [e.label, taskTimelineDot(e.type)]), [
    ['unknown', 'bg-sky-500'], ['acceptancePassed', 'bg-brand-500'],
    ['acceptanceRejected 还有漏水', 'bg-danger-500'], ['acceptanceRejectedGeneric', 'bg-danger-500'],
  ]);
});

test('a construction worker submitting before the rest of the team does not start customer acceptance', () => {
  const events = taskTimeline({
    orderType: 'renovation', additions: [],
    logs: [{ ...log('complete', '40'), awaitingAcceptance: false }, {
      ...log('dispatch', '00'), source: 'management', assigned: true,
    }],
  }, translate, localize, String);
  assert.deepEqual(events.map((entry) => entry.label), ['workSubmitted', 'assigned']);
});
