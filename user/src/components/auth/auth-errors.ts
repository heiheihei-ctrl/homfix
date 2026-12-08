import { isAxiosError } from 'axios';

type Field = 'phone' | 'code' | 'email' | 'password';

export type AuthIssue = {
  key: string;
  fields?: Field[];
};

export function authRequestIssue(error: unknown, action: 'login' | 'register' | 'sendCode'): AuthIssue {
  if (isAxiosError<{ message?: string }>(error)) {
    const { status, data } = error.response ?? {};
    switch (data?.message) {
      case 'Invalid verification code.':
      case 'Invalid test verification code.':
        return { key: 'authFeedback.invalidCode', fields: ['code'] };
      case 'Request a new verification code.':
      case 'Verification code already used.':
        return { key: 'authFeedback.expiredCode', fields: ['code'] };
      case 'Invalid email or password.':
        return { key: 'authFeedback.credentials', fields: ['email', 'password'] };
      case 'This account has been disabled.':
        return { key: 'authFeedback.disabled' };
    }
    if (action === 'register' && status === 409) {
      return { key: 'authFeedback.phoneRegistered', fields: ['phone'] };
    }
  }
  return { key: 'authFeedback.' + action + 'Failed' };
}
