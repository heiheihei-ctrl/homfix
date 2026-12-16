const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MobileAuthService } = require('../dist/mobile/mobile-auth.service');
const { MobileController } = require('../dist/mobile/mobile.controller');
const { configuredSmsSender } = require('../dist/mobile/ali-sms');
const { validateSecurityConfig } = require('../dist/auth/security-config');
const { JwtService } = require('@nestjs/jwt');
const { randomBytes } = require('node:crypto');

const testEnv = {
  NODE_ENV: 'test',
  HOMFIX_LOGIN_SANDBOX: 'true',
  DATABASE_URL: 'postgresql://db/homfix',
  PGBOUNCER_HOST: 'pool',
};

test('test phone login works without an SMS challenge on a pooled QA database', async () => {
  const saved = process.env;
  try {
    process.env = { ...testEnv };
    const service = new MobileAuthService({
      mobileAccount: { findUnique: async ({ where }) => where.kind_phone },
    });
    service.session = async account => account;
    service.sendContactOtp = () => assert.fail('unexpected SMS');
    service.verifyOtp = () => assert.fail('unexpected SMS challenge');
    for (const kind of ['customer', 'worker']) {
      for (const phone of ['+60100000001', '+60100000002']) {
        const body = { phone, code: '123456' };
        assert.deepEqual(await service.login(body, kind), { kind, phone });
        assert.deepEqual(await service.sendOtp(body), { success: true, expiresIn: 0, testMode: true });
        await assert.rejects(service.login({ phone, code: '111111' }, kind), { status: 401 });
        await assert.rejects(service.login({ phone }, kind), { status: 401 });
      }
    }
    const controller = Object.assign(Object.create(MobileController.prototype), {
      auth: service, limits: { otp: () => assert.fail('unexpected SMS quota') },
    });
    assert.equal((await controller.dispatch({ method: 'POST' }, { phone: '+60100000001' }, {}, 'auth/otp/send')).testMode, true);
    assert.throws(() => configuredSmsSender('+60100000001'), /disabled/);
    assert.throws(() => validateSecurityConfig({ ...testEnv, NODE_ENV: 'production' }), /requires NODE_ENV=test/);
    service.verifyOtp = async () => { throw Error('normal OTP required'); };
    for (const env of [{ NODE_ENV: 'test' }, { ...testEnv, NODE_ENV: 'production' },
      { ...testEnv, HOMFIX_LOGIN_SANDBOX: 'false' }]) {
      process.env = env;
      await assert.rejects(service.login({ phone: '+60100000001', code: '123456' }, 'worker'), /normal OTP required/);
    }
  } finally {
    process.env = saved;
  }
});

test('test sessions cannot be used after disabling the test login', async () => {
  const saved = process.env;
  try {
    process.env = { ...testEnv };
    const account = { id: 'test', kind: 'customer', phone: '+60100000001', tokenVersion: 1 };
    const auth = new MobileAuthService({ mobileAccount: { findUnique: async () => account } },
      new JwtService({ secret: randomBytes(32).toString('hex') }));
    const session = await auth.login({ phone: account.phone, code: '123456' }, 'customer');
    const header = 'Bearer ' + session.accessToken;
    assert.equal((await auth.authenticate(header)).id, account.id);
    process.env.HOMFIX_LOGIN_SANDBOX = 'false';
    await assert.rejects(auth.authenticate(header), { status: 401 });
  } finally {
    process.env = saved;
  }
});
