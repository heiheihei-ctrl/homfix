import { translate } from '@/i18n';
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/auth';
import { getMessageApi } from '@/components/MessageBridge';

/** 后端统一错误结构（见 backend ApiExceptionFilter） */
export interface ApiErrorBody {
  statusCode: number;
  code?: string;
  error: string;
  message: string | string[];
  path?: string;
}

/** 业务层统一抛出的错误类型 */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: ApiErrorBody,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

// ---------- 请求拦截：自动携带 Token ----------
http.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

// ---------- 响应拦截：统一错误处理 ----------
let redirecting = false;

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorBody>) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    const status = error.response?.status ?? 0;
    const body = error.response?.data;
    const raw = body?.message;
    let text = Array.isArray(raw)
      ? raw.map((message) => translate(message)).join('；')
      : raw && translate(raw);

    if (!text) {
      if (error.code === 'ECONNABORTED') text = translate('请求超时，请检查网络');
      else if (!error.response) text = translate('网络异常，无法连接服务器');
      else text = translate('请求失败（{0}）', [status]);
    }

    const isLoginRequest = error.config?.url?.includes('/auth/login') ?? false;
    const message = getMessageApi();

    if (status === 401 && !isLoginRequest) {
      // Token 失效：清理登录态并跳回登录页（防止并发请求重复跳转）
      useAuthStore.getState().logout();
      if (!redirecting) {
        redirecting = true;
        message?.warning(translate('登录已过期，请重新登录'));
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.replace(`/login?redirect=${redirect}`);
      }
    } else if (status === 403) {
      message?.error(text || translate('无权限访问'));
    } else if (!isLoginRequest) {
      // 登录接口的错误交给登录页自己展示
      message?.error(text);
    }

    return Promise.reject(new ApiError(text, status, body));
  },
);

/** 便捷方法：直接返回 data */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await http.request<T>(config);
  return response.data;
}
