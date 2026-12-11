import { isAxiosError } from 'axios';

import { api } from './client';
import type { VerificationMethod } from './email-change';

const path = '/auth/phone-change';

export const phoneChangeApi = {
  async sendCurrent(method: VerificationMethod) {
    await api.post(path + '/current/send', { method });
  },
  async verifyCurrent(code: string, method: VerificationMethod) {
    const { data } = await api.post<{ proof: string }>(path + '/current/verify', { code, method });
    return data.proof;
  },
  async sendNew(phone: string, proof: string) {
    await api.post(path + '/new/send', { phone, proof });
  },
  async verifyNew(phone: string, proof: string, code: string) {
    const { data } = await api.post<{ phone: string }>(path + '/new/verify', {
      phone,
      proof,
      code,
    });
    return data.phone;
  },
};

export function phoneChangeError(error: unknown) {
  if (!isAxiosError<{ code?: string }>(error)) return 'network';
  switch (error.response?.data?.code) {
    case 'otp_invalid':
      return 'invalidCode';
    case 'otp_expired':
      return 'expiredCode';
    case 'otp_cooldown':
      return 'cooldown';
    case 'phone_proof_expired':
      return 'identityExpired';
    case 'phone_invalid':
      return 'invalidPhone';
    case 'phone_same':
      return 'samePhone';
    case 'phone_taken':
      return 'takenPhone';
    default:
      return 'network';
  }
}
