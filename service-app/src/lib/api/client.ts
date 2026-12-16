import { create, isAxiosError, type AxiosError } from 'axios';
import { Platform } from 'react-native';

import { translateErrorCode } from '@/lib/api/errors';
import i18n from '@/lib/i18n';
import { productionBaseUrl } from '@/lib/production-api';
import { otpDeviceId } from '@/lib/storage/otp-device';
import { clearSessionTokens, getAccessToken } from '@/lib/storage/secure-store';
import { setupMocks } from '@/mocks/setup';
import type { ApiErrorBody } from '@/types';

const fallbackBaseUrl = Platform.select({
  android: 'http://10.0.2.2:3000/api',
  default: 'http://localhost:3000/api',
});

const configuredBaseUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const developmentBaseUrl = Platform.OS === 'web' && configuredBaseUrl
  ? '/api'
  : configuredBaseUrl || fallbackBaseUrl || 'http://localhost:3000/api';

export const API_BASE_URL = (__DEV__ ? developmentBaseUrl : productionBaseUrl(configuredBaseUrl, Platform.OS === 'web')).replace(/\/$/, '');

export const USE_MOCK = __DEV__ && process.env.EXPO_PUBLIC_USE_MOCK === 'true';

/** Server origin without the `/api` prefix, used to resolve uploaded files. */
const API_ORIGIN = (() => {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return '';
  }
})();

/**
 * Worker uploads are stored as `/uploads/...` relative paths, so the app must
 * put the API host back in front of them before handing them to an image.
 */
export function resolveMediaUrl(uri?: string | null): string | undefined {
  if (!uri) return undefined;
  if (/^[a-z][a-z0-9+.-]*:/i.test(uri) || uri.startsWith('//')) return uri;
  return `${API_ORIGIN}/${uri.replace(/^\/+/, '')}`;
}

export const api = create({
  baseURL: USE_MOCK ? API_BASE_URL : `${API_BASE_URL}/mobile`,
  timeout: 30_000,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
});

type UnauthorizedHandler = () => void | Promise<void>;
let unauthorizedHandler: UnauthorizedHandler | null = null;
let handlingUnauthorized = false;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

api.interceptors.request.use(async (config) => {
  if (/^\/auth\/(otp|(email|phone)-change\/(current|new))\/send$/.test(config.url ?? '')) {
    config.headers['X-Device-Id'] = await otpDeviceId();
  }
  const token = await getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['Accept-Language'] = i18n.language || 'en';
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';
    const isLogin = url === '/auth/worker-login' || url === '/auth/otp/send';

    if (status === 401 && !isLogin && !handlingUnauthorized) {
      handlingUnauthorized = true;
      try {
        // An in-flight request from a previous session cannot log out a new user.
        const token = await getAccessToken();
        if (!token || error.config?.headers.Authorization === 'Bearer ' + token) {
          if (unauthorizedHandler) await unauthorizedHandler();
          else await clearSessionTokens();
        }
      } finally {
        handlingUnauthorized = false;
      }
    }

    return Promise.reject(error);
  },
);

/**
 * The worker API only returns English prose for a few state conflicts, and the
 * client knows which step produced them, so map the known strings for the UI.
 */
const MESSAGE_KEY_BY_TEXT: Record<string, string> = {
  'Complete required training first.': 'actions.blockedTraining',
  'Task is not active.': 'actions.alreadyDone',
  'Task is not pending.': 'actions.alreadyDone',
  'Task is not in the expected state.': 'actions.alreadyDone',
  'Your credit score is below the threshold for accepting jobs.': 'credit.restricted',
  'Task is not in progress.': 'actions.alreadyDone',
  'Complete the three-step verification first.': 'complete.needVerification',
  'Submit the standard inspection result first.': 'complete.needDetection',
  'Select the standard test items.': 'detect.needItems',
  'Customer must confirm the quote first.': 'complete.needQuote',
  'Worker account not registered.': 'auth.workerNotRegistered',
  'Your account is pending verification.': 'auth.pendingVerification',
  'This account has been disabled.': 'auth.accountDisabled',
};

export function getApiErrorMessage(error: unknown): string {
  if (isAxiosError<ApiErrorBody & { code?: string }>(error)) {
    const body = error.response?.data;
    const translated = translateErrorCode(body?.code);
    if (translated) return translated;

    const message = body?.message;
    if (Array.isArray(message) && message.length > 0) return message.join('\n');
    if (typeof message === 'string' && message.trim()) {
      const key = MESSAGE_KEY_BY_TEXT[message.trim()];
      return key ? i18n.t(key) : message;
    }

    if (error.code === 'ECONNABORTED') return i18n.t('errors.timeout');
    if (!error.response) return i18n.t('errors.network');
    if ((error.response.status ?? 0) >= 500) return i18n.t('errors.server');
    if (error.response.status === 401) return i18n.t('errors.unauthorized');
  }

  if (error instanceof Error && error.message) return error.message;
  return i18n.t('common.somethingWentWrong');
}

if (USE_MOCK) {
  setupMocks(api);
}
