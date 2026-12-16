const assert = require('node:assert/strict');
const test = require('node:test');
const { MobileAndroidPush } = require('../dist/mobile/mobile-android-push');
const { pushOrderNotification } = require('../dist/mobile/mobile-notification');

test('queue sends only to the signed-in account and opens the corresponding order or task', async (t) => {
  for (const scope of ['USER', 'WORKER']) {
    const keyName = `JPUSH_${scope}_APP_KEY`;
    const secretName = `JPUSH_${scope}_MASTER_SECRET`;
    const oldKey = process.env[keyName];
    const oldSecret = process.env[secretName];
    process.env[keyName] = 'test-app-key';
    process.env[secretName] = 'test-secret';
    t.after(() => {
      if (oldKey === undefined) delete process.env[keyName];
      else process.env[keyName] = oldKey;
      if (oldSecret === undefined) delete process.env[secretName];
      else process.env[secretName] = oldSecret;
    });
  }
  const accounts = {
    buyer: { id: 'buyer', kind: 'customer', blocked: false, state: {} },
    tech: { id: 'tech', kind: 'worker', blocked: false, state: {} },
  };
  const devices = {
    buyer: [{ data: { registrationId: 'buyer-rid-123' } }],
    tech: [{ data: { registrationId: 'worker-rid-456' } }],
  };
  const queued = [];
  const db = {
    $queryRaw: async () => [],
    mobileAccount: {
      findUnique: async ({ where }) => accounts[where.id],
      update: async ({ where, data }) => Object.assign(accounts[where.id], data),
    },
    managementRecord: {
      create: async ({ data }) => queued.push({ ...data, createdAt: new Date(), updatedAt: new Date() }),
      findMany: async ({ where }) => where.module ? devices[where.data.equals] : queued.slice(),
      updateMany: async () => ({ count: 1 }),
      delete: async ({ where }) => queued.splice(queued.findIndex((event) => event.id === where.id), 1),
    },
  };
  const sent = [];
  t.mock.method(global, 'fetch', async (url, request) => {
    assert.equal(url, 'https://api.jpush.cn/v3/push');
    sent.push(JSON.parse(request.body));
    return Response.json({ msg_id: String(sent.length) });
  });
  await pushOrderNotification('buyer', {
    code: 'payment_success', title: 'Paid', body: 'Payment received', orderNo: 'HMF-12',
  }, db);
  await pushOrderNotification('tech', {
    code: 'auto_dispatched', title: 'Assigned', body: 'New task', orderNo: 'HMF-12', params: { taskId: '42' },
  }, db);
  await new MobileAndroidPush(db).tick();

  assert.equal(queued.length, 0);
  assert.deepEqual(sent.map(({ audience }) => audience.registration_id), [['buyer-rid-123'], ['worker-rid-456']]);
  assert.match(sent[0].notification.android.intent.url, /order\/HMF-12.*scheme=homfixuser/);
  assert.match(sent[1].notification.android.intent.url, /task\/42.*scheme=serviceapp/);
  assert.equal(sent[1].notification.android.extras.target, '42');
});
