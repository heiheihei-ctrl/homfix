const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MobileLearningService } = require('../dist/mobile/mobile-learning.service');

function fixture() {
  const data = { code: 'water', name: '水路改造', type: 'elective', chapters: ['A', 'B'] };
  const account = { id: 'worker', technicianId: null, state: { courses: [
    { id: data.code, completed: true, progress: 100 },
  ] } };
  const db = {
    managementRecord: { findMany: async () => [{ data }] },
    $transaction: async (run) => run(db),
    $queryRaw: async () => [],
    mobileAccount: {
      findUniqueOrThrow: async () => account,
      update: async ({ data }) => Object.assign(account, data),
    },
  };
  const learning = new MobileLearningService({}, db);
  const request = (resource, answers, id = data.code) => learning.handle({
    account, method: answers ? 'POST' : 'GET', path: [resource, id], body: { answers },
  });
  return { account, data, request };
}

const questions = [9, 1].map((score, i) => ({
  id: 'Q' + i, prompt: { zh: '题目' + i }, options: [{ zh: '甲' }, { zh: '乙' }],
  answerIndex: i, score,
}));

test('only a configured course has an online exam and no default questions are served', async () => {
  const { data, request, account } = fixture();
  for (const exam of [undefined, { questions: [] }, { questions: [{}] }]) {
    data.exam = exam;
    assert.equal((await request('courses')).items[0].hasExam, false);
    assert.deepEqual(await request('learning-exams'), []);
    await assert.rejects(request('exams'), { status: 400 });
    await assert.rejects(request('exams', [0]), { status: 400 });
  }
  await assert.rejects(request('exams', undefined, 'missing'), { status: 404 });
  data.exam = { questions, passScore: 90 };
  const course = (await request('courses')).items[0];
  assert.equal(course.hasExam, true);
  assert.equal('exam' in course, false);
  assert.equal((await request('learning-exams')).length, 1);
  assert.deepEqual(await request('exams'), questions.map(({ answerIndex, ...publicFields }) => publicFields));
  account.state.courses[0].completed = false;
  await assert.rejects(request('exams'), { status: 400 });
  await assert.rejects(request('exams', [0, 1]), { status: 400 });
});

test('grading uses configured weights and pass percentage and persists the result', async () => {
  const { data, request, account } = fixture();
  data.exam = { questions, passScore: 91 };
  await assert.rejects(request('exams', [0]), { status: 400 });
  assert.equal((await request('exams', [0, 0])).passed, false);
  await assert.rejects(request('exams', [0, 0]), /Wait 10 minutes/);
  account.state.courses[0].examAttempts[0].takenAt = new Date(Date.now() - 11 * 60_000).toISOString();
  data.exam.passScore = 90;
  assert.deepEqual(await request('exams', [0, 0]), { correct: 1, total: 2, ratio: 0.9, passed: true });
  assert.equal(account.state.courses[0].examAttempts[0].score, 90);
  delete data.exam;
  assert.equal((await request('learning-exams'))[0].onlineExam, 'passed');
  await assert.rejects(request('exams', [0, 0]), { status: 400 });
});

test('registration excludes past, started and closed sessions but keeps later slots in UTC+8', async () => {
  const { availablePracticalSessions } = require('../dist/management/practical-sessions');
  const rows = ['09:00', '10:00', '10:01', '11:00', ''].map((time, i) => ({
    id: String(i), data: { date: '2026-12-15', time, status: i === 3 ? 'CLOSED' : 'OPEN' },
  }));
  const result = availablePracticalSessions(rows, Date.parse('2026-12-15T02:00:00Z'));
  assert.deepEqual(result.map((item) => item.examAt), ['2026-12-15 10:01']);
});

test('expired centers disappear and a stale application cannot be submitted', async () => {
  const account = { id: 'worker', technicianId: 1, state: { courses: [{ id: 'water', completed: true, examPassed: true }] } };
  const sessions = [
    { id: 'past', data: { centerName: 'A', date: '2001-01-01', time: '10:00' } },
    { id: 'future', data: { centerName: 'B', date: '2099-01-01', time: '10:00-12:00', name: 'Morning' } },
  ];
  const rows = { 'cert-sessions': sessions, 'cert-centers': [], courses: [{ id: 'water', data: {} }] };
  const db = {
    managementRecord: { findMany: async ({ where }) => rows[where.module] },
    $transaction: async (run) => run(db),
    $queryRaw: async () => [],
    mobileAccount: { findUniqueOrThrow: async () => account },
  };
  const learning = new MobileLearningService({}, db);
  const centers = () => learning.handle({ account, method: 'GET', path: ['cert-centers'], body: {} });
  const listed = await centers();
  assert.deepEqual(listed.sessions, ['Morning']);
  assert.deepEqual(listed.centers.map((entry) => entry.name.zh), ['B']);
  assert.equal(listed.sessionOptions[0].centerId, listed.centers[0].id);
  rows['cert-centers'] = ['A', 'B'].map((name) => ({ id: name, data: { name, nextSession: '2001-01-01' } }));
  assert.deepEqual((await centers()).centers, [{ id: 'B', name: 'B', nextSession: '2099-01-01' }]);
  sessions[1].data.date = '2001-01-02';
  assert.deepEqual(await centers(), { centers: [], sessions: [], sessionOptions: [] });
  await assert.rejects(learning.handle({
    account, method: 'POST', path: ['cert-applications'],
    body: { courseId: 'water', session: 'future', centerId: 'B' },
  }), /Choose an available exam session/);
});
