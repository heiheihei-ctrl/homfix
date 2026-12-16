export function validateSecurityConfig(config: Record<string, unknown>) {
  if (config.HOMFIX_LOGIN_SANDBOX === 'true' && config.NODE_ENV !== 'test') {
    throw new Error('HOMFIX_LOGIN_SANDBOX requires NODE_ENV=test');
  }
  for (const name of ['JWT_SECRET', 'WORKER_PAYOUT_ENCRYPTION_SECRET']) {
    const key = config[name];
    if (typeof key !== 'string' || key !== key.trim() || Buffer.byteLength(key) < 32 ||
        new Set(key).size < 8 || /change[-_ ]?(?:me|this)|placeholder|example|your[-_ ]?secret/i.test(key)) {
      throw new Error(name + ' must contain at least 32 bytes of random key material');
    }
  }
  if (config.JWT_SECRET === config.WORKER_PAYOUT_ENCRYPTION_SECRET) {
    throw new Error('JWT_SECRET and WORKER_PAYOUT_ENCRYPTION_SECRET must be independent');
  }
  if (config.TRUST_PROXY_HOPS !== undefined && !/^[0-9]$/.test(String(config.TRUST_PROXY_HOPS))) {
    throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 9');
  }
  return config;
}

// Test data may use the same database and pool as the rest of the QA stack.
export function isLoginSandbox() {
  return process.env.NODE_ENV === 'test' && process.env.HOMFIX_LOGIN_SANDBOX === 'true';
}

export function isLocalOtpMode() {
  if (process.env.ALLOW_DEMO_OTP !== 'true' ||
      !['test', 'development'].includes(process.env.NODE_ENV ?? '')) return false;
  const origins = process.env.CORS_ORIGINS ?? 'http://localhost';
  return origins.split(',').every(origin => {
    try {
      return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin.trim()).hostname);
    } catch {
      return false;
    }
  });
}
