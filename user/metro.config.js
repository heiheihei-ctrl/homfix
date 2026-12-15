const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const v8 = require('node:v8');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const { withApiProxy } = require('./metro-api-proxy');

const config = withApiProxy(getDefaultConfig(__dirname));
// Keep Gradle bundles and the running dev server from rewriting the same V8 index.
config.fileMapCacheDirectory = path.join(
  os.tmpdir(),
  'homfix-user-metro',
  String(v8.cachedDataVersionTag()),
  process.env.NODE_ENV === 'production' ? 'release' : 'dev',
);
fs.mkdirSync(config.fileMapCacheDirectory, { recursive: true });

module.exports = withNativeWind(config, {
  input: './src/global.css',
});
