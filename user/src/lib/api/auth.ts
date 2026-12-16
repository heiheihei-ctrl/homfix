import { api } from '@/lib/api/client';
import type { AuthSession, User } from '@/types';

export interface PhoneLoginInput {
  mode: 'phone';
  phone: string;
  code: string;
}

export interface EmailLoginInput {
  mode: 'email';
  email: string;
  password: string;
}

export type LoginInput = PhoneLoginInput | EmailLoginInput;

export interface RegisterInput {
  name: string;
  phone: string;
  code: string;
  password: string;
}

export const authApi = {
  async sendOtp(phone: string) {
    const { data } = await api.post<{
      success: boolean;
      expiresIn: number;
      testMode?: boolean;
      demoCode?: string;
    }>('/auth/otp/send', { phone });
    return data;
  },

  async login(input: LoginInput) {
    const { data } = await api.post<AuthSession>('/auth/login', input);
    return data;
  },

  async register(input: RegisterInput) {
    const { data } = await api.post<AuthSession>('/auth/register', input);
    return data;
  },

  async profile() {
    const { data } = await api.get<User>('/auth/profile');
    return data;
  },
};
