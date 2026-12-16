const assert = require('node:assert/strict');
const { after, before } = require('node:test');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const serviceLocation = { latitude: 5.4131, longitude: 100.3288 };
const location = { ...serviceLocation, accuracy: 10 };

// Each test file runs in its own node:test process. Keep real uploaded files off the workspace.
const cwd = process.cwd();
let temp;
before(() => {
  temp = mkdtempSync(join(tmpdir(), 'homfix-worker-evidence-'));
  process.chdir(temp);
});
after(() => {
  process.chdir(cwd);
  if (temp) rmSync(temp, { recursive: true, force: true });
});

function savedPhoto(paths) {
  assert.equal(paths.length, 1);
  assert.match(paths[0], /^\/uploads\/orders\/[\w/-]+\/[a-f0-9-]{36}\.png$/);
  assert.equal(readFileSync(join(temp, paths[0])).toString('base64'), png.split(',')[1]);
  return paths[0];
}

module.exports = { png, savedPhoto, location, serviceLocation };
