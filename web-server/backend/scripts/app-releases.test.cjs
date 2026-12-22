const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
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

test('Android allows an omitted or blank digest and still advertises the update', async () => {
  for (const sha256 of [undefined, null, '', '   ']) {
    const controller = makeController();
    const published = await controller.publish('user', 'android', { ...release, sha256 });
    assert.equal(Object.hasOwn(published, 'sha256'), false);
    assert.deepEqual(await controller.latest('user', 'android', '1.0.0'), { release: published });
  }
});

test('a blank digest is calculated for a locally hosted APK', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'homfix-release-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.mock.method(process, 'cwd', () => root);
  await mkdir(join(root, 'uploads', 'apk'), { recursive: true });
  await writeFile(join(root, 'uploads', 'apk', 'user-1.2.3.apk'), 'test apk');
  const url = 'https://example.org:18443/uploads/apk/user-1.2.3.apk';
  const local = await makeController().publish('user', 'android', { ...release, url }, 'example.org');
  assert.equal(local.sha256, createHash('sha256').update('test apk').digest('hex'));
  const remote = await makeController().publish('user', 'android', { ...release, url }, 'other.example.org');
  assert.equal(remote.sha256, undefined);
  const missing = await makeController().publish('user', 'android', { ...release, url: url.replace('user', 'missing') }, 'example.org');
  assert.equal(missing.sha256, undefined);
});

test('a local admin can publish an APK on the HomFix server without entering a digest', async (t) => {
  const url = 'https://101.96.217.132:18443/uploads/apk/staff-1.2.3.apk';
  const bytes = Buffer.from('PK\x03\x04test apk');
  const get = t.mock.method(global, 'fetch', async (input, options) => {
    assert.equal(String(input), url);
    assert.equal(options.redirect, 'error');
    return new Response(bytes, { headers: { 'content-length': String(bytes.length) } });
  });
  const controller = makeController();
  await controller.publish('worker', 'android', { ...release, url }, 'localhost:3000');
  const { release: latest } = await controller.latest('worker', 'android', '1.0.4');
  assert.equal(latest.sha256, createHash('sha256').update(bytes).digest('hex'));
  for (const other of [url.replace('18443', '443'), url.replace('101.96.217.132', 'other.example.org'),
    url.replace('/apk/', '/other/'), url + '?extra=1']) {
    await makeController().publish('user', 'android', { ...release, url: other }, 'localhost:3000');
  }
  assert.equal(get.mock.callCount(), 1);
});

test('failure to obtain a digest does not block publication or version lookup', async (t) => {
  const url = 'https://101.96.217.132:18443/uploads/apk/user-1.2.3.apk';
  for (const get of [async () => { throw new Error('offline'); }, async () => new Response('no APK')]) {
    const mocked = t.mock.method(global, 'fetch', get);
    const controller = makeController();
    await controller.publish('user', 'android', { ...release, url }, 'localhost:3000');
    const { release: latest } = await controller.latest('user', 'android', '1.0.5');
    assert.equal(latest.url, url);
    assert.equal(latest.sha256, undefined);
    mocked.mock.restore();
  }
});

test('Android validates supplied SHA-256 and exposes it on latest', async () => {
  const controller = makeController();
  for (const sha256 of [123, false, 'x'.repeat(64), '0'.repeat(63)]) {
    await assert.rejects(controller.publish('worker', 'android', { ...release, sha256 }), /SHA-256/);
  }
  const sha256 = 'AB12'.repeat(16);
  await controller.publish('worker', 'android', { ...release, sha256 });
  const latest = await controller.latest('worker', 'android', '1.0.0');
  assert.equal(latest.release.sha256, sha256.toLowerCase());
});

test('malformed Android digests are not advertised and iOS does not need an APK digest', async () => {
  const legacy = makeController({ ...release, sha256: 'invalid' });
  assert.deepEqual(await legacy.latest('user', 'android', '1.0.0'), { release: null });
  const controller = makeController();
  const ios = { ...release, url: 'https://apps.apple.com/app/id1234' };
  await controller.publish('user', 'ios', ios);
  assert.equal((await controller.latest('user', 'ios', '1.0.0')).release.url, ios.url);
});
