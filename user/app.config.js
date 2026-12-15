const { withAndroidStyles } = require('expo/config-plugins');

module.exports = ({ config }) => {
  config = withAndroidStyles(config, (mod) => {
    for (const style of mod.modResults.resources.style ?? []) {
      if (!['AppTheme', 'Theme.App.SplashScreen'].includes(style.$.name)) continue;
      const name = 'android:windowLightStatusBar';
      const items = (style.item ?? []).filter((item) => item.$.name !== name);
      style.item = [...items, { $: { name }, _: 'true' }];
    }
    return mod;
  });

  const appKey = process.env.JPUSH_APP_KEY?.trim();
  if (!appKey || process.env.EAS_BUILD_PLATFORM === 'ios') return config;

  const vendorOptions = JSON.parse(process.env.JPUSH_ANDROID_VENDORS || '{}');
  const { xiaomi, huawei, honor, oppo, vivo, meizu } = vendorOptions;
  return {
    ...config,
    android: {
      ...config.android,
      blockedPermissions: [
        ...(config.android?.blockedPermissions || []),
        'android.permission.ACCESS_BACKGROUND_LOCATION',
        'android.permission.READ_PHONE_STATE',
        'android.permission.GET_TASKS',
      ],
    },
    plugins: [...(config.plugins || []), ['jpush-react-native', {
      appKey, xiaomi, huawei, honor, oppo, vivo, meizu,
    }]],
    extra: { ...config.extra, androidPushEnabled: true },
  };
};
