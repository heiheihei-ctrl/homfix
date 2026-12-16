const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AppReleasesController } = require('../dist/app-content/app-releases.controller');

function makeController(value) {
  let row = value ? { value } : null;
  const db = {
    mobileContent: {
      findFirst: async () => row,
      create: async ({ data }) => { row = data; },
    },
    $transaction: async (operation) => operation(db),
  };
  return new AppReleasesController(db);
}

const release = { version: '1.2.3', url: 'https://cdn.example.org/app.apk', notes: 'Update' };

test('publishing Android requires a valid APK SHA-256 and exposes it on latest', async () => {
  const controller = makeController();
  for (const sha256 of [undefined, 123, '', 'x'.repeat(64), '0'.repeat(63)]) {
    await assert.rejects(controller.publish('worker', 'android', { ...release, sha256 }), /SHA-256/);
  }
  const sha256 = 'AB12'.repeat(16);
  await controller.publish('worker', 'android', { ...release, sha256 });
  const latest = await controller.latest('worker', 'android', '1.0.0');
  assert.equal(latest.release.sha256, sha256.toLowerCase());
});

test('unsigned legacy APKs are not advertised and iOS does not need an APK digest', async () => {
  const legacy = makeController(release);
  assert.deepEqual(await legacy.latest('user', 'android', '1.0.0'), { release: null });
  const controller = makeController();
  const ios = { ...release, url: 'https://apps.apple.com/app/id1234' };
  await controller.publish('user', 'ios', ios);
  assert.equal((await controller.latest('user', 'ios', '1.0.0')).release.url, ios.url);
});
