const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const { withApiProxy } = require('./metro-api-proxy');

const config = withApiProxy(getDefaultConfig(__dirname));

module.exports = withNativeWind(config, {
  input: './src/global.css',
});
