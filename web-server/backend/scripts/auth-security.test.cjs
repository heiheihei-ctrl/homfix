const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { validateSecurityConfig, isLocalOtpMode } = require('../dist/auth/security-config');
const { managementMenu } = require('../dist/management/management-access');
const { MobileAuthService } = require('../dist/mobile/mobile-auth.service');
const { RolePermissionsService } = require('../dist/users/role-permissions.service');

test('secrets must be strong, independent and present', () => {
  const jwt = randomBytes(32).toString('hex');
  const valid = { JWT_SECRET: jwt, WORKER_PAYOUT_ENCRYPTION_SECRET: randomBytes(32).toString('hex') };
  assert.equal(validateSecurityConfig(valid), valid);
  for (const key of [undefined, 'please-change-this-secret', '1'.repeat(32), jwt]) {
    assert.throws(() => validateSecurityConfig({ ...valid, WORKER_PAYOUT_ENCRYPTION_SECRET: key }));
  }
});

test('OTP demo requires explicit opt-in, local origins and development/test mode', () => {
  const env = process.env;
  try {
    process.env = { NODE_ENV: 'development', CORS_ORIGINS: 'http://localhost:5173' };
    assert.equal(isLocalOtpMode(), false);
    process.env.ALLOW_DEMO_OTP = 'true';
    assert.equal(isLocalOtpMode(), true);
    process.env.NODE_ENV = 'production';
    assert.equal(isLocalOtpMode(), false);
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGINS = 'https://localhost.example.com';
    assert.equal(isLocalOtpMode(), false);
  } finally {
    process.env = env;
  }
});

test('sensitive modules enforce role and operation before menu access', async () => {
  for (const role of ['staff', 'branch']) {
    for (const module of ['settings', 'coupons', 'worker-certs', 'worker-credentials', 'withdrawals']) {
      for (const op of ['read', 'create', 'update', 'delete', 'photos', 'review']) {
        assert.throws(() => managementMenu(module, op, role), { status: 403 });
      }
    }
  }
  for (const module of ['withdrawals', 'after-sales', 'unknown', 'constructor']) {
    for (const op of ['create', 'update', 'delete']) {
      assert.throws(() => managementMenu(module, op, 'admin'), { status: 403 });
    }
  }
  assert.equal(managementMenu('withdrawals', 'review', 'finance'), '/admin/withdrawals');
  const roles = new RolePermissionsService({ rolePermission: { findUnique: async () => ({ menus: [] }) } });
  await assert.rejects(roles.requireAny('finance', ['/admin/withdrawals']), { status: 403 });
});

test('blocked or pending technicians cannot obtain JWT, short registration password is rejected', async () => {
  for (const status of ['DISABLED', 'PENDING_AUDIT']) {
    const auth = new MobileAuthService({ technician: { findUnique: async () => ({ status }) } }, {
      signAsync: () => assert.fail('must not sign'),
    });
    await assert.rejects(auth.session({ kind: 'worker', technicianId: 1 }), { status: 401 });
    await assert.rejects(auth.login({ password: 'short' }, 'customer', true), { status: 400 });
  }
});

for (const kind of ['customer', 'worker']) {
  test(`${kind} sessions have no time limit but still enforce revocation and account status`, async () => {
    const { JwtService } = require('@nestjs/jwt');
    const jwt = new JwtService({
      secret: randomBytes(32).toString('hex'),
      verifyOptions: { clockTimestamp: Math.floor(Date.now() / 1000) + 30 * 86400 },
    });
    const account = { id: randomUUID(), kind, technicianId: kind === 'worker' ? 1 : null, tokenVersion: 2 };
    const db = {
      mobileAccount: { findUnique: async () => account },
      technician: { findUnique: async () => ({ role: 'TECHNICIAN', status: 'AVAILABLE' }) },
      order: { findMany: async () => [] },
      serviceItem: { findMany: async () => [] },
      managementRecord: { findUnique: async () => null, findMany: async () => [] },
    };
    const auth = new MobileAuthService(db, jwt);
    const { accessToken } = await auth.session(account);
    const header = 'Bearer ' + accessToken;
    assert.equal(jwt.decode(accessToken).exp, undefined);
    assert.equal((await auth.authenticate(header)).id, account.id);
    const legacy = jwt.sign({ sub: account.id, kind, tokenVersion: account.tokenVersion },
      { audience: 'homfix-mobile', expiresIn: '1d' });
    await assert.rejects(auth.authenticate('Bearer ' + legacy), { status: 401 });
    account.blocked = true;
    await assert.rejects(auth.authenticate(header), { status: 401 });
    account.blocked = false;
    account.tokenVersion++;
    await assert.rejects(auth.authenticate(header), { status: 401 });
  });
}

// Optional integration test. Use a dedicated local database with migrations already applied.
test('concurrent withdrawal review, quotas, password change, JWT revocation and role menu enforcement', {
  skip: !process.env.HOMFIX_AUTH_TEST_DATABASE_URL,
}, async (t) => {
  const url = new URL(process.env.HOMFIX_AUTH_TEST_DATABASE_URL);
  assert(['127.0.0.1', 'localhost'].includes(url.hostname));
  const { PrismaClient } = require('@prisma/client');
  const db = new PrismaClient({ datasourceUrl: url.href });
  const { WithdrawalReviewService } = require('../dist/management/withdrawal-review.service');
  const { RateLimitService } = require('../dist/auth/rate-limit.service');
  const { AuthService } = require('../dist/auth/auth.service');
  const { JwtStrategy } = require('../dist/auth/strategies/jwt.strategy');
  const { JwtService } = require('@nestjs/jwt');
  const bcrypt = require('bcryptjs');
  const id = randomUUID();
  const secret = randomBytes(32).toString('hex');
  const jwt = new JwtService({ secret });
  const password = randomBytes(16).toString('hex');
  const user = await db.user.create({ data: {
    username: id, password: await bcrypt.hash(password, 4), role: 'finance', mustChangePassword: true,
  } });
  t.after(async () => {
    await db.managementRecord.deleteMany({ where: { id } });
    await db.user.delete({ where: { id: user.id } });
    await db.mobileAccount.deleteMany({ where: { id } });
    await db.$disconnect();
  });
  const login = new AuthService(db, jwt);
  const strategy = new JwtStrategy({ getOrThrow: () => secret }, db);
  await assert.rejects(login.login({ username: id, password }), { status: 400 });
  const result = await login.login({ username: id, password, newPassword: randomBytes(16).toString('hex') });
  const payload = jwt.verify(result.accessToken);
  assert.equal((await strategy.validate(payload)).id, user.id);
  await db.user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
  await assert.rejects(strategy.validate(payload), { status: 401 });
  const mobile = new MobileAuthService(db, jwt);
  const account = await db.mobileAccount.create({ data: { kind: 'customer', phone: id, id } });
  const token = 'Bearer ' + (await mobile.session(account)).accessToken;
  assert.equal((await mobile.authenticate(token)).id, id);
  await db.mobileAccount.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });
  await assert.rejects(mobile.authenticate(token), { status: 401 });

  const review = new WithdrawalReviewService(db);
  const allocations = [{ orderNo: id, amount: 42 }];
  await db.managementRecord.create({ data: { module: 'withdrawals', id, data: { status: 'PENDING', allocations } } });
  const results = await Promise.allSettled(['PAID', 'REJECTED'].map(status => review.review(id, { status }, user)));
  assert.equal(results.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(results.find(item => item.status === 'rejected').reason.status, 409);
  const row = await db.managementRecord.findUniqueOrThrow({ where: { id } });
  assert.deepEqual(row.data.allocations, allocations);
  assert.equal(row.data.reviewer, id);
  assert(row.data.reviewedAt);

  const rates = new RateLimitService(db);
  const badLogin = () => rates.login(id, id, async () => { throw new Error('bad password'); });
  for (let i = 0; i < 5; i++) await assert.rejects(badLogin(), /bad password/);
  await assert.rejects(badLogin(), { status: 429 });
  await rates.login(id, 'different', async () => true);
  const quotas = await Promise.allSettled(Array.from({ length: 12 }, () => rates.diagnosis(id, 'ai')));
  assert.equal(quotas.filter(item => item.status === 'fulfilled').length, 10);
  const req = { get: () => id, ip: id };
  for (let i = 0; i < 10; i++) await rates.otp(req, id);
  await assert.rejects(rates.otp(req, id), { status: 429 });
});
