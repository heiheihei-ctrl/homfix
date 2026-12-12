module.exports = ({ config }) => {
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
