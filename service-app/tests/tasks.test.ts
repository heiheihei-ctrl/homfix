import assert from 'node:assert/strict';
import test from 'node:test';

import { taskJobProgress, taskStage, taskStatusDisplay } from '../src/lib/task-display.ts';
import {
  EXAM_PASS_RATIO,
  QUOTE_LABOR_RANGE,
  REJECT_CREDIT_PENALTY,
  acceptBlockReason,
  availableActions,
  completionGaps,
  creditAfterReject,
  earningsSummary,
  isTrainingComplete,
  nextStatusAfterAction,
  quoteNeedsReview,
  quoteRepairFee,
  quoteTotal,
  repairLogDate,
  scoreExam,
  skillMatch,
  checkinGaps,
} from '../src/lib/tasks.ts';

const courses = (flags: boolean[]) => flags.map((completed) => ({ completed, examPassed: true }));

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

test('archived survey and stale completion states cannot mask a rejected acceptance', () => {
  const task = {
    kind: 'repair', status: 'done', archivedSurvey: true, surveyReportSubmitted: true,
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

test('labour outside the reference range needs review; boundaries are inclusive', () => {
  assert.equal(quoteNeedsReview(QUOTE_LABOR_RANGE.min), false);
  assert.equal(quoteNeedsReview(QUOTE_LABOR_RANGE.max), false);
  assert.equal(quoteNeedsReview(QUOTE_LABOR_RANGE.min - 1), true);
  assert.equal(quoteNeedsReview(QUOTE_LABOR_RANGE.max + 1), true);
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
