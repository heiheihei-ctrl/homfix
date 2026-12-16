import { create, isAxiosError, type AxiosError } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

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

/** 真机上 localhost 指向手机自己，开发时改用 Metro 所在电脑的局域网地址 */
function devHostBaseUrl(): string | null {
  const host = Constants.expoConfig?.hostUri?.split(':')[0]?.trim();
  if (!host || !/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  return `http://${host}:3000/api`;
}

function resolveBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!__DEV__) return productionBaseUrl(configured, Platform.OS === 'web');
  if (__DEV__ && Platform.OS === 'web' && configured) return '/api';
  const isLocal = !configured || /^(https?:\/\/)?(localhost|127\.0\.0\.1)[:/]/.test(configured);
  if (__DEV__ && isLocal) {
    const devHost = devHostBaseUrl();
    if (devHost) return devHost;
  }
  return configured || fallbackBaseUrl || 'http://localhost:3000/api';
}

export const API_BASE_URL = resolveBaseUrl().replace(/\/$/, '');

export const USE_MOCK = __DEV__ && process.env.EXPO_PUBLIC_USE_MOCK === 'true';

export const api = create({
  baseURL: USE_MOCK ? API_BASE_URL : `${API_BASE_URL}/mobile`,
  timeout: 30_000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

let unauthorizedHandler: (() => void) | null = null;
let handlingUnauthorized = false;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

api.interceptors.request.use(async (config) => {
  if (/^\/auth\/(otp|(email|phone)-change\/(current|new))\/send$/.test(config.url ?? '')) {
    config.headers['X-Device-Id'] = await otpDeviceId();
  }
  const token = await getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['Accept-Language'] = i18n.language || 'en';
  return config;
});

api.interceptors.response.use(
  (response) => {
    const contentType = response.headers['content-type'];
    if (__DEV__ && Platform.OS === 'web' && typeof contentType === 'string' && contentType.includes('text/html')) {
      throw new Error('The API returned a web page. Restart Expo to load the API proxy.');
    }
    return response;
  },
  async (error: AxiosError<ApiErrorBody>) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';
    const isAuthRequest = url.includes('/auth/');

    if (status === 401 && !isAuthRequest && !handlingUnauthorized) {
      handlingUnauthorized = true;
      await clearSessionTokens();
      unauthorizedHandler?.();
      handlingUnauthorized = false;
    }

    return Promise.reject(error);
  },
);

export function getApiErrorMessage(error: unknown): string {
  if (isAxiosError<ApiErrorBody>(error)) {
    if (error.response?.data?.code === 'warranty_expired') {
      return i18n.t('orderDetail.warrantyExpired');
    }
    if (error.response?.data?.code === 'payment_amount_below_minimum') {
      return i18n.t('errors.paymentAmountBelowMinimum');
    }
    if (error.response?.data?.code === 'payment_checkout_unavailable') {
      return i18n.t('errors.paymentCheckoutUnavailable');
    }
    const message = error.response?.data?.message;
    if (Array.isArray(message) && message.length > 0) return message.join('\n');
    if (typeof message === 'string' && message.trim()) return message;

    if (error.code === 'ECONNABORTED') return i18n.t('errors.timeout');
    if (!error.response) return i18n.t('errors.network');
    if ((error.response.status ?? 0) >= 500) return i18n.t('errors.server');
    if (error.response.status === 401) return i18n.t('errors.unauthorized');
  }

  if (error instanceof Error && error.message) return error.message;
  return i18n.t('common.somethingWentWrong');
}

export function getBookingErrorMessage(error: unknown): string {
  if (!isAxiosError<ApiErrorBody>(error)) return i18n.t('common.somethingWentWrong');
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return i18n.t('errors.timeout');
  }
  const response = error.response;
  if (!response) return i18n.t('errors.network');
  if (response.status === 401) return i18n.t('errors.unauthorized');
  if (response.status === 404) return i18n.t('booking.serviceUnavailable');
  if (response.status >= 500) return i18n.t('errors.server');

  // Older servers return the message without a code.
  switch (response.data?.code ?? response.data?.message) {
    case 'booking_address_required':
    case 'Add a service address first.':
      return i18n.t('booking.selectAddressError');
    case 'booking_address_outside_coverage':
    case 'Address is outside this service center city.':
      return i18n.t('booking.outsideCoverage');
    case 'booking_future_appointment_required':
    case 'Choose a future appointment.':
      return i18n.t('booking.futureAppointmentRequired');
    case 'booking_urgent_today_only':
      return i18n.t('booking.urgentTodayOnly');
    case 'booking_contact_required':
      return i18n.t('booking.contactError');
    case 'Service not found.':
      return i18n.t('booking.serviceUnavailable');
    default:
      return i18n.t('common.somethingWentWrong');
  }
}

if (USE_MOCK) {
  setupMocks(api);
}
