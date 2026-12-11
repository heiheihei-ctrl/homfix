import { isAxiosError } from 'axios';

import { api } from './client';

const endpoint = '/auth/email-change';
export type VerificationMethod = 'phone' | 'email';

export const emailChangeApi = {
  async status() {
    const { data } = await api.get<{ canUseEmail: boolean }>(endpoint + '/status');
    return data.canUseEmail;
  },
  async sendIdentity(method: VerificationMethod) {
    await api.post(endpoint + '/current/send', { method });
  },
  async verifyIdentity(method: VerificationMethod, code: string) {
    const { data } = await api.post<{ proof: string }>(endpoint + '/current/verify', {
      method,
      code,
    });
    return data.proof;
  },
  async sendNew(email: string, proof: string) {
    await api.post(endpoint + '/new/send', { email, proof });
  },
  async verifyNew(email: string, proof: string, code: string) {
    const { data } = await api.post<{ email: string }>(endpoint + '/new/verify', {
      email,
      proof,
      code,
    });
    return data.email;
  },
};

const errors: Record<string, string> = {
  otp_invalid: 'invalidCode',
  otp_expired: 'expiredCode',
  otp_cooldown: 'limited',
  phone_proof_expired: 'identityExpired',
  email_invalid: 'invalidEmail',
  email_same: 'sameEmail',
  email_taken: 'takenEmail',
  email_unverified: 'emailUnavailable',
};

export function emailChangeError(error: unknown) {
  if (!isAxiosError<{ code?: string }>(error)) return 'network';
  const code = error.response?.data?.code;
  return (code && errors[code]) || (error.response?.status === 429 ? 'limited' : 'network');
}
