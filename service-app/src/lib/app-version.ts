import Constants from 'expo-constants';

import appConfig from '../../app.json';

export const APP_VERSION = Constants.expoConfig?.version ?? appConfig.expo.version;
