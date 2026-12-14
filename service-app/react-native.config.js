const pushConfigured = Boolean(process.env.JPUSH_APP_KEY?.trim());

// Without the push config plugin, the native SDK's manifest placeholders are unset.
module.exports = {
  dependencies: pushConfigured ? {} : {
    'jpush-react-native': { platforms: { android: null } },
    'jcore-react-native': { platforms: { android: null } },
  },
};
