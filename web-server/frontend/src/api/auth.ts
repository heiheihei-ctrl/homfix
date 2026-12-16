import { request } from './request';
import type { UserInfo } from '@/stores/auth';

export interface LoginParams {
  username: string;
  password: string;
  newPassword?: string;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: UserInfo;
}

export const authApi = {
  login: (data: LoginParams) =>
    request<LoginResult>({ url: '/auth/login', method: 'POST', data }),
  profile: () => request<UserInfo>({ url: '/auth/profile', method: 'GET' }),
};
