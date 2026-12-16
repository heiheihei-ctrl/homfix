import assert from 'node:assert/strict';
import test from 'node:test';

import { hideCustomerDetails, taskJobProgress, taskStage, taskStatusDisplay, ticketStatusKey } from '../src/lib/task-display.ts';

test('warranty progress follows the visit independently of the completed order', () => {
  for (const [stage, step, label] of [
    ['visit', 3, 'scheduled'], ['doing', 3, 'repairing'], ['waiting_confirm', 4, 'acceptance'], ['done', 5, 'done'],
  ] as const) {
    const progress = taskJobProgress({ kind: 'repair', status: 'doing', warrantyRework: true, orderState: 'completed' }, stage);
    assert.equal(progress.current, step);
    assert.equal(ticketStatusKey(stage), 'tickets.' + label);
  }
});
import {
  EXAM_PASS_RATIO,
  parseLaborFee,
  quoteLaborRange,
  REJECT_CREDIT_PENALTY,
  acceptBlockReason,
  availableActions,
  completionGaps,
  creditAfterReject,
  earningsSummary,
  isTrainingComplete,
  nextStatusAfterAction,
  quoteRepairFee,
  quoteTotal,
  repairLogDate,
  scoreExam,
  skillMatch,
  checkinGaps,
} from '../src/lib/tasks.ts';

const courses = (flags: boolean[]) => flags.map((completed) => ({ completed, examPassed: true }));

test('one-day construction opens completion first without a daily log', () => {
  const task = {
    kind: 'repair', status: 'doing', role: 'tech', constructionWork: true,
    verified: true, detected: true, quoteAccepted: true, checkinDone: true, trainingComplete: true,
  } as const;
  assert.deepEqual(availableActions(task), ['complete', 'addition']);
  assert.deepEqual(availableActions({ ...task, repairDays: 1 }), ['complete', 'addition']);
  assert.deepEqual(availableActions({ ...task, repairDays: 2 }), ['log', 'addition', 'complete']);
  assert.deepEqual(availableActions({ ...task, checkinDone: false }), ['checkin']);
  assert.deepEqual(availableActions({ ...task, rectification: true }), ['log', 'complete']);
});

test('rectification allows photo logs and resubmission only while working on site', () => {
  const task = {
    kind: 'repair', status: 'doing', role: 'tech', rectification: true,
    verified: true, detected: true, quoteAccepted: true, checkinDone: true, trainingComplete: true,
  } as const;
  assert.deepEqual(availableActions(task), ['log', 'complete']);
  assert.deepEqual(availableActions({ ...task, checkinDone: false }), ['checkin']);
  assert.deepEqual(availableActions({ ...task, status: 'waiting_confirm' }), []);
});

test('warranty rework goes straight from on-site check-in to completion without billing', () => {
  const visit = {
    kind: 'repair', status: 'doing', role: 'tech', warrantyRework: true,
    verified: false, detected: false, quoteAccepted: false, checkinDone: false, trainingComplete: true,
  } as const;
  assert.deepEqual(availableActions(visit), ['checkin']);
  assert.deepEqual(availableActions({ ...visit, checkinDone: true }), ['complete']);
  assert.deepEqual(availableActions({ ...visit, role: 'designer' }), []);
  for (const status of ['waiting_confirm', 'done', 'cancelled'] as const) {
    assert.deepEqual(availableActions({ ...visit, status }), []);
  }
});

test('construction log dates switch at midnight UTC+08:00', () => {
  assert.equal(repairLogDate(Date.parse('2026-12-11T15:59:59Z')), '2026-12-11');
  assert.equal(repairLogDate(Date.parse('2026-12-11T16:00:00Z')), '2026-12-12');
});

test('survey confirmation, payment and construction acceptance have distinct task stages', () => {
  const task = { kind: 'repair' as const, surveyReportSubmitted: true };
  assert.equal(taskStage({ ...task, status: 'waiting_confirm', orderState: 'repair_quote' }), 'waiting_confirm');
  assert.equal(taskStage({ ...task, status: 'waiting_payment', orderState: 'pay_first' }), 'waiting_payment');
  assert.equal(taskStage({
    ...task, status: 'waiting_confirm', orderState: 'repair_acceptance', constructionWork: true,
  }), 'waiting_acceptance');
  assert.equal(taskStage({ ...task, status: 'done', orderState: 'completed' }), 'done');
});

test('construction order status stays in progress through rework, acceptance and final payment', () => {
  const stale = { kind: 'repair', status: 'done', surveyReportSubmitted: true } as const;
  assert.equal(taskStage({ ...stale, orderState: 'repairing' }), 'doing');
  assert.equal(taskStage({ ...stale, orderState: 'repair_acceptance' }), 'waiting_acceptance');
  assert.equal(taskStatusDisplay({ orderState: 'repairing' }, 'done'), 'doing');
  assert.equal(taskStatusDisplay({ orderState: 'construction' }, 'doing'), 'doing');
  assert.equal(taskStatusDisplay({ orderState: 'rectification' }, 'doing'), 'rectification');
  assert.equal(taskStatusDisplay({ orderState: 'repair_acceptance' }, 'waiting_acceptance'), 'waiting_acceptance');
  assert.equal(taskStatusDisplay({ orderState: 'acceptance' }, 'waiting_payment'), 'waiting_payment');
  assert.equal(taskStatusDisplay({ orderState: 'completed' }, 'done'), 'done');
});

test('individual construction status follows acceptance and arrival even when teammates are working', () => {
  const task = {
    kind: 'construction', constructionWork: true, orderState: 'construction',
    surveyReportSubmitted: false, status: 'todo',
  } as const;
  const accepted = { ...task, status: 'doing' } as const;
  const arrived = { ...accepted, checkin: { at: '2026-12-15T10:00:00Z', photoCount: 1 } };
  const submitted = { ...arrived, status: 'waiting_confirm' } as const;
  for (const [worker, expected, step] of [
    [task, 'todo', 1], [accepted, 'visit', 2], [arrived, 'doing', 3],
    [submitted, 'waiting_team', 3],
  ] as const) {
    const stage = taskStage(worker);
    assert.equal(taskStatusDisplay(worker, stage), expected);
    assert.equal(taskJobProgress(worker, stage).current, step);
  }
  assert.equal(taskStatusDisplay({ orderState: 'repairing' }, 'todo'), 'todo');
  assert.equal(taskStatusDisplay({ orderState: 'repairing' }, 'visit'), 'visit');
});

test('designers can upload immediately after accepting, with optional on-site check-in', () => {
  const design = {
    kind: 'design', role: 'designer', status: 'doing', verified: false, detected: false,
    quoteAccepted: false, checkinDone: false, trainingComplete: true,
  } as const;
  assert.deepEqual(availableActions(design), ['design', 'checkin']);
  assert.deepEqual(availableActions({ ...design, checkinDone: true }), ['design']);
  assert.equal(taskStage({ ...design, surveyReportSubmitted: false }), 'doing');
  assert.deepEqual(availableActions({ ...design, role: 'tech', kind: 'repair' }), ['checkin']);
});

test('design progress does not imply an on-site visit', () => {
  assert.equal(taskJobProgress({ kind: 'design', status: 'waiting_confirm' }, 'waiting_confirm').current, 2);
  assert.equal(taskJobProgress({ kind: 'design', status: 'done' }, 'done').current, 3);
});

test('a submitted renovation survey stays complete independently of later construction', () => {
  const task = { kind: 'repair', orderType: 'renovation', surveyReportSubmitted: true, status: 'done' } as const;
  const active = { ...task, status: 'doing', surveyReportSubmitted: false } as const;
  assert.equal(taskJobProgress(active, 'survey').current, 3);
  assert.equal(taskJobProgress(active, 'survey').survey, true);
  assert.ok(!taskJobProgress({ ...active, constructionWork: true }, 'doing').survey);
  for (const orderState of ['repair_quote', 'construction', 'acceptance', 'rectification']) {
    const survey = { ...task, archivedSurvey: orderState !== 'repair_quote', orderState };
    assert.equal(taskStage(survey), 'done');
    assert.equal(taskStatusDisplay(survey, 'done'), 'done');
    assert.deepEqual(taskJobProgress(survey, 'done'), {
      survey: true, current: 4, completed: true, hasRectification: false, reviewFailed: false,
    });
  }
});

test('stale construction completion cannot mask a rejected acceptance', () => {
  const task = {
    kind: 'repair', status: 'done', constructionWork: true, surveyReportSubmitted: true,
    orderState: 'completed', acceptanceRejectedAt: ['2026-12-12T15:30:00+08:00'],
  } as const;
  const stale = { ...task, acceptanceRejectedAt: [...task.acceptanceRejectedAt] };
  assert.equal(taskStage(stale), 'rectification');
  assert.equal(taskStatusDisplay(stale, taskStage(stale)), 'rectification');
  assert.deepEqual(taskJobProgress(stale, taskStage(stale)), {
    current: 5, completed: false, hasRectification: true, reviewFailed: true,
  });

  const resubmitted = { ...stale, orderState: 'repair_acceptance' };
  assert.equal(taskStage(resubmitted), 'waiting_acceptance');
  assert.deepEqual(taskJobProgress(resubmitted, taskStage(resubmitted)), {
    current: 5, completed: false, hasRectification: true, reviewFailed: false,
  });
  const acceptedAt = '2026-12-12T16:00:00+08:00';
  const unpaid = { ...resubmitted, acceptedAt };
  assert.equal(taskStage(unpaid), 'waiting_payment');
  assert.deepEqual(taskJobProgress(unpaid, taskStage(unpaid)), {
    current: 6, completed: false, hasRectification: true, reviewFailed: false,
  });
  const paid = { ...stale, acceptedAt };
  assert.equal(taskStage(paid), 'done');
  assert.deepEqual(taskJobProgress(paid, taskStage(paid)), {
    current: 6, completed: true, hasRectification: true, reviewFailed: false,
  });
});

test('a first-pass acceptance reserves a fifth step for completion', () => {
  const review = { kind: 'repair', status: 'waiting_confirm', orderState: 'repair_acceptance',
    surveyReportSubmitted: true } as const;
  assert.deepEqual(taskJobProgress(review, taskStage(review)), {
    current: 4, completed: false, hasRectification: false, reviewFailed: false,
  });
  const accepted = { ...review, acceptedAt: '2026-12-12T15:30:00+08:00' };
  assert.deepEqual(taskJobProgress(accepted, taskStage(accepted)), {
    current: 5, completed: false, hasRectification: false, reviewFailed: false,
  });
  const completed = { ...accepted, status: 'done', orderState: 'completed' } as const;
  assert.deepEqual(taskJobProgress(completed, taskStage(completed)), {
    current: 5, completed: true, hasRectification: false, reviewFailed: false,
  });
});

test('a historical reject_work event can reopen a stale completed tile without a structured rejection', () => {
  const task = {
    kind: 'repair', status: 'done', orderState: 'completed', surveyReportSubmitted: true,
    logs: [{ id: 'reject', at: '2026-12-12T15:30:00+08:00', text: { en: 'reject_work' }, type: 'info' }],
  } as const;
  assert.equal(taskStage({ ...task, logs: [...task.logs] }), 'rectification');
});

test('required training is complete when every course is done or none is required', () => {
  assert.equal(isTrainingComplete(courses([])), true);
  assert.equal(isTrainingComplete(courses([true, true])), true);
  assert.equal(isTrainingComplete(courses([true, false])), false);
  assert.equal(isTrainingComplete([{ completed: true, examPassed: false }]), false);
});

test('skill matching uses any overlap between worker and task skills', () => {
  assert.equal(skillMatch(['plumbing', 'masonry'], ['plumbing']), true);
  assert.equal(skillMatch(['plumbing'], ['masonry', 'waterproofing']), false);
  assert.equal(skillMatch([], ['plumbing']), false);
  assert.equal(skillMatch(['plumbing'], []), false);
});

test('accept is blocked when the task is not pending or training is unfinished', () => {
  assert.equal(acceptBlockReason({ status: 'todo', trainingComplete: true }), null);
  assert.equal(acceptBlockReason({ status: 'doing', trainingComplete: true }), 'not_pending');
  assert.equal(acceptBlockReason({ status: 'done', trainingComplete: true }), 'not_pending');
  assert.equal(acceptBlockReason({ status: 'todo', trainingComplete: false }), 'training');
  assert.equal(
    acceptBlockReason({ status: 'doing', trainingComplete: false }),
    'not_pending',
  );
});

test('check-in requires only a before photo', () => {
  assert.deepEqual(checkinGaps({ beforePhotos: 1 }), []);
  assert.deepEqual(checkinGaps({ beforePhotos: 0 }), ['before_photo']);
});

test('repair fee excludes the call-out fee, total includes it', () => {
  const quote = { visitFee: 100, laborFee: 500, auxFee: 150, urgentFee: 50 };
  assert.equal(quoteRepairFee(quote), 700);
  assert.equal(quoteTotal(quote), 800);
  assert.equal(quoteRepairFee({ visitFee: 0, laborFee: 0, auxFee: 0, urgentFee: 0 }), 0);
});

test('labour reference ranges are calculated for display', () => {
  for (const [price, min, max] of [[0, 0, 1], [8, 7, 9], [99.95, 89.95, 109.95],
    [100, 0, 200], [360, 260, 460], [4800, 3800, 5800], [12600, 2600, 22600]]) {
    assert.deepEqual(quoteLaborRange(price), { min, max });
  }
});

test('labour input keeps the entered amount above and below the suggested range', () => {
  assert.deepEqual(quoteLaborRange(3800), { min: 2800, max: 4800 });
  for (const value of ['0.01', '2799.99', '2800', '4800', '4800.01', '42000']) {
    assert.equal(parseLaborFee(value), Number(value));
  }
  assert.equal(parseLaborFee('0.00'), 0);
  for (const invalid of [undefined, '', '0.001', '-1', '1e4', 'abc', '9'.repeat(400)]) {
    assert.equal(parseLaborFee(invalid), null);
  }
});

test('completion gaps differ for repair, construction and designer work', () => {
  const repair = completionGaps({
    role: 'tech',
    kind: 'repair',
    afterPhotos: 0,
    designFiles: 0,
    surveyReport: false,
  });
  assert.deepEqual(repair, ['after_photo']);

  assert.deepEqual(
    completionGaps({
      role: 'tech',
      kind: 'repair',
      afterPhotos: 2,
      designFiles: 0,
      surveyReport: false,
    }),
    [],
  );

  assert.deepEqual(
    completionGaps({
      role: 'tech',
      kind: 'construction',
      afterPhotos: 1,
      designFiles: 0,
      surveyReport: false,
    }),
    [],
  );

  assert.deepEqual(
    completionGaps({
      role: 'designer',
      kind: 'design',
      afterPhotos: 0,
      designFiles: 0,
      surveyReport: true,
    }),
    ['design_file'],
  );

  assert.deepEqual(
    completionGaps({
      role: 'designer',
      kind: 'survey',
      afterPhotos: 0,
      designFiles: 0,
      surveyReport: false,
    }),
    ['survey_report'],
  );
});

test('earnings summary splits settled and pending amounts', () => {
  const summary = earningsSummary([
    { laborFee: 1500, settled: true },
    { laborFee: 2500, settled: false },
    { laborFee: 1100, settled: true },
  ]);
  assert.deepEqual(summary, { settled: 2600, pending: 2500, total: 5100 });
  assert.deepEqual(earningsSummary([]), { settled: 0, pending: 0, total: 0 });
});

test('rejecting a job deducts credit but never goes below zero', () => {
  assert.equal(creditAfterReject(95), 95 - REJECT_CREDIT_PENALTY);
  assert.equal(creditAfterReject(1), 0);
  assert.equal(creditAfterReject(0), 0);
});

test('exam scoring passes only at or above the pass ratio', () => {
  const key = [0, 1, 2, 3, 0];
  const allRight = scoreExam([0, 1, 2, 3, 0], key);
  assert.equal(allRight.correct, 5);
  assert.equal(allRight.ratio, 1);
  assert.equal(allRight.passed, true);

  const fourRight = scoreExam([0, 1, 2, 3, 1], key);
  assert.equal(fourRight.correct, 4);
  assert.equal(fourRight.ratio, EXAM_PASS_RATIO);
  assert.equal(fourRight.passed, true);

  const threeRight = scoreExam([0, 1, 2, 9, 9], key);
  assert.equal(threeRight.ratio, 0.6);
  assert.equal(threeRight.passed, false);

  assert.deepEqual(scoreExam([], []), { correct: 0, total: 0, ratio: 0, passed: false });
});

test('task status transitions follow the action taken', () => {
  assert.equal(nextStatusAfterAction('todo', 'accept'), 'doing');
  assert.equal(nextStatusAfterAction('todo', 'reject'), 'rejected');
  assert.equal(nextStatusAfterAction('doing', 'complete'), 'waiting_confirm');
  assert.equal(nextStatusAfterAction('doing', 'unable'), 'unable');
  assert.equal(nextStatusAfterAction('waiting_confirm', 'complete'), 'waiting_confirm');
  assert.equal(nextStatusAfterAction('done', 'accept'), 'done');
});

test('only inspected repair tasks can quote', () => {
  const task = {
    kind: 'repair', role: 'tech', status: 'doing', checkinDone: true,
    verified: true, detected: false, quoteAccepted: false, trainingComplete: true,
  } as const;
  assert.deepEqual(availableActions(task), ['detect', 'unable']);
  assert.deepEqual(availableActions({ ...task, detected: true }), ['quote', 'unable']);
  assert.ok(!availableActions({ ...task, detected: true, kind: 'construction' }).includes('quote'));
});

test('contact actions disappear on closed visits and masked responses', () => {
  const task = { id: '123', status: 'doing', phone: '6011111111' } as const;
  assert.equal(hideCustomerDetails(task), false);
  assert.equal(hideCustomerDetails({ ...task, status: 'unable' }), true);
  assert.equal(hideCustomerDetails({ ...task, status: 'cancelled', id: 'rework-123' }), true);
  assert.equal(hideCustomerDetails({ ...task, status: 'done', id: 'design-123' }), true);
  assert.equal(hideCustomerDetails({ ...task, phone: '601*****' }), true);
});
