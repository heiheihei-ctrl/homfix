import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { isLocalOtpMode, isLoginSandbox } from '../auth/security-config';
import { workerIdentity } from '../technicians/worker-roles';
import { JwtService } from '@nestjs/jwt';
import { Prisma, MobileAccount } from '@prisma/client';
import { createHash, randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { readCreditSettings } from '../technicians/technician-credit';
import { loadWorkboardEarnings } from '../common/utils/worker-earnings';
import { configuredSmsSender } from './ali-sms';
import { configuredOtpEmailSender } from './otp-email';
import { loadWorkerAverageRating } from './order-reviews';
import { Document, document, json, phoneNumber, required, text } from './mobile.utils';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const PHONE_CHANGE_AUDIENCE = 'homfix-phone-change';
const EMAIL_CHANGE_AUDIENCE = 'homfix-email-change';
const PHONE_CHANGE_TTL_SECONDS = 15 * 60;

function mobileAudience() {
  return isLoginSandbox() ? 'homfix-mobile-test' : 'homfix-mobile';
}

function otpHashInput(code: string, binding?: string) {
  const value = `${isLocalOtpMode() ? 'local' : 'sms'}:${code}`;
  return binding ? createHash('sha256').update(JSON.stringify([binding, value])).digest('hex') : value;
}

type ContactOtpChallenge = { key: string; binding: string; throttleKey?: string };

function emailChallenge(account: MobileAccount, target: string, phase: 'phone' | 'current' | 'new') {
  return {
    key: `email-change:${phase === 'phone' ? account.phone : target}`,
    binding: JSON.stringify([account.id, account.phone, account.email, phase, target]),
    throttleKey: `email-change-account:${account.id}:${phase}`,
  };
}

function phoneChangeChallenge(account: MobileAccount, phone: string): ContactOtpChallenge {
  const phase = phone === account.phone ? 'current' : 'new';
  return {
    key: `phone-change:${phone}`,
    binding: JSON.stringify([account.id, account.phone, phase, phone]),
    ...(phase === 'new' ? { throttleKey: `phone-change-account:${account.id}` } : {}),
  };
}

function phoneChangeEmailChallenge(account: MobileAccount, email: string): ContactOtpChallenge {
  return {
    key: `phone-change-email:${email}`,
    binding: JSON.stringify([account.id, account.phone, 'email', email]),
  };
}

function contactChangeError(code: string, message: string) {
  return new BadRequestException({ code, message });
}

/** 手机号归一化为纯数字：本地号码以 0 开头时补 60，便于和师傅档案里的格式比对 */
const phoneDigits = (value: string): string => {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `60${digits.slice(1)}`;
  return digits;
};

@Injectable()
export class MobileAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async sendOtp(body: Document) {
    const phone = phoneNumber(body.phone);
    if (isLoginSandbox()) return { success: true, expiresIn: 0, testMode: true };
    return this.sendContactOtp(phone);
  }

  private async sendContactOtp(
    phone: string,
    challenge?: ContactOtpChallenge,
    sender = configuredSmsSender,
  ) {
    const local = isLocalOtpMode();
    const deliver = local ? undefined : sender(phone);
    const code = String(randomInt(100000, 1000000));
    const hash = await bcrypt.hash(otpHashInput(code, challenge?.binding), 10);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const cooldownBefore = new Date(now.getTime() - OTP_COOLDOWN_MS);
    const reserve = async (database: Pick<Prisma.TransactionClient, '$executeRaw'>, key: string) => {
      const reserved = await database.$executeRaw`
      INSERT INTO mobile_otps (phone, hash, "expiresAt", attempts, "sentAt")
      VALUES (${key}, ${hash}, ${expiresAt}, 0, ${now})
      ON CONFLICT (phone) DO UPDATE SET
        hash = EXCLUDED.hash, "expiresAt" = EXCLUDED."expiresAt",
        attempts = 0, "sentAt" = EXCLUDED."sentAt"
      WHERE mobile_otps."sentAt" <= ${cooldownBefore}
    `;
      if (!reserved) {
        throw contactChangeError('otp_cooldown', 'Please wait 60 seconds before requesting another code.');
      }
    };
    const key = challenge?.key ?? phone;
    const throttleKey = challenge?.throttleKey;
    if (throttleKey) {
      await this.prisma.$transaction(async (transaction) => {
        await reserve(transaction, throttleKey);
        await reserve(transaction, key);
      });
    } else {
      await reserve(this.prisma, key);
    }
    try {
      await deliver?.(code);
    } catch (error) {
      await this.prisma.mobileOtp.deleteMany({
        where: { phone: { in: throttleKey ? [key, throttleKey] : [key] }, hash },
      });
      throw error;
    }
    return { success: true, expiresIn: OTP_TTL_MS / 1000, ...(local ? { demoCode: code } : {}) };
  }

  private async verifyOtp(phone: string, code: unknown, challenge?: ContactOtpChallenge) {
    const expired = () => challenge
      ? contactChangeError('otp_expired', 'Request a new verification code.')
      : new UnauthorizedException('Request a new verification code.');
    phone = challenge?.key ?? phone;
    const otp = await this.prisma.mobileOtp.findUnique({ where: { phone } });
    if (!otp || otp.expiresAt.getTime() <= Date.now() || otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw expired();
    }
    const attempt = await this.prisma.mobileOtp.updateMany({
      where: { phone, hash: otp.hash, expiresAt: { gt: new Date() }, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (!attempt.count) throw expired();
    if (!(await bcrypt.compare(otpHashInput(required(code, 'code'), challenge?.binding), otp.hash))) {
      throw challenge
        ? contactChangeError('otp_invalid', 'Invalid verification code.')
        : new UnauthorizedException('Invalid verification code.');
    }
    const consumed = await this.prisma.mobileOtp.deleteMany({ where: { phone, hash: otp.hash } });
    if (!consumed.count) throw expired();
  }

  emailChangeStatus(account: MobileAccount) {
    return {
      canUseEmail: Boolean(account.email && document(account.profile).verifiedEmail === account.email),
    };
  }

  async emailChangeIdentity(account: MobileAccount, body: Document, verify: boolean) {
    const useEmail = body.method === 'email';
    const target = useEmail ? account.email : account.phone;
    if (!target || (useEmail && !this.emailChangeStatus(account).canUseEmail)) {
      throw contactChangeError('email_unverified', 'Use your phone or contact support.');
    }
    const challenge = emailChallenge(account, target, useEmail ? 'current' : 'phone');
    if (!verify) {
      return this.sendContactOtp(target, challenge, useEmail ? configuredOtpEmailSender : configuredSmsSender);
    }
    await this.verifyOtp(target, body.code, challenge);
    const proof = await this.jwt.signAsync(
      { sub: account.id, tokenVersion: account.tokenVersion, phone: account.phone, email: account.email },
      { audience: EMAIL_CHANGE_AUDIENCE, expiresIn: PHONE_CHANGE_TTL_SECONDS },
    );
    return { proof };
  }

  async emailChangeNew(account: MobileAccount, body: Document, verify: boolean) {
    const email = await this.validatedNewEmail(account, body);
    const challenge = emailChallenge(account, email, 'new');
    if (!verify) return this.sendContactOtp(email, challenge, configuredOtpEmailSender);

    await this.verifyOtp(email, body.code, challenge);
    try {
      const updated = await this.prisma.$executeRaw`
        UPDATE mobile_accounts
        SET email = ${email}, profile = profile || jsonb_build_object(
          'email', ${email}::text, 'verifiedEmail', ${email}::text
        )
        WHERE id = ${account.id} AND "tokenVersion" = ${account.tokenVersion} AND phone = ${account.phone}
          AND email IS NOT DISTINCT FROM ${account.email}::text AND NOT blocked
      `;
      if (!updated) throw contactChangeError('phone_proof_expired', 'Verify your identity again.');
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2002' || (error.code === 'P2010' && error.meta?.code === '23505'))) {
        throw contactChangeError('email_taken', 'This email is already linked to another account.');
      }
      throw error;
    }
    return { email };
  }

  private async validatedNewEmail(account: MobileAccount, body: Document) {
    const proof = await this.jwt.verifyAsync<{ sub: string; tokenVersion: number; phone: string; email: string | null }>(
      typeof body.proof === 'string' ? body.proof : '',
      { audience: EMAIL_CHANGE_AUDIENCE },
    ).catch(() => null);
    if (proof?.sub !== account.id || proof.tokenVersion !== account.tokenVersion || proof.phone !== account.phone || proof.email !== account.email) {
      throw contactChangeError('phone_proof_expired', 'Verify your identity again.');
    }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
      throw contactChangeError('email_invalid', 'Enter a valid email address.');
    }
    const currentEmail = account.email ?? document(account.profile).email;
    if (email === currentEmail && this.emailChangeStatus(account).canUseEmail) {
      throw contactChangeError('email_same', 'Enter a different email address.');
    }
    const owner = await this.prisma.mobileAccount.findUnique({ where: { email }, select: { id: true } });
    if (owner && owner.id !== account.id) {
      throw contactChangeError('email_taken', 'This email is already linked to another account.');
    }
    return email;
  }

  async sendCurrentPhoneCode(account: MobileAccount, method: unknown) {
    const email = this.phoneChangeEmail(account, method);
    if (email) return this.sendContactOtp(email, phoneChangeEmailChallenge(account, email), configuredOtpEmailSender);
    return this.sendContactOtp(account.phone, phoneChangeChallenge(account, account.phone));
  }

  async verifyCurrentPhone(account: MobileAccount, code: unknown, method: unknown) {
    const email = this.phoneChangeEmail(account, method);
    const target = email ?? account.phone;
    const challenge = email ? phoneChangeEmailChallenge(account, email) : phoneChangeChallenge(account, target);
    await this.verifyOtp(target, code, challenge);
    const proof = await this.jwt.signAsync({ sub: account.id, tokenVersion: account.tokenVersion, phone: account.phone, ...(email ? { email } : {}) }, {
      audience: PHONE_CHANGE_AUDIENCE,
      expiresIn: PHONE_CHANGE_TTL_SECONDS,
    });
    return { proof };
  }

  private phoneChangeEmail(account: MobileAccount, method: unknown) {
    if (method !== 'email') return null;
    if (!account.email || !this.emailChangeStatus(account).canUseEmail) {
      throw contactChangeError('email_unverified', 'Use your phone or submit an account recovery request.');
    }
    return account.email;
  }

  async sendNewPhoneCode(account: MobileAccount, body: Document) {
    const phone = await this.validatedNewPhone(account, body);
    return this.sendContactOtp(phone, phoneChangeChallenge(account, phone));
  }

  async changePhone(account: MobileAccount, body: Document) {
    const phone = await this.validatedNewPhone(account, body);
    await this.verifyOtp(phone, body.code, phoneChangeChallenge(account, phone));
    try {
      await this.prisma.$transaction(async (transaction) => {
        const updated = await transaction.$executeRaw`
          UPDATE mobile_accounts
          SET phone = ${phone}, profile = jsonb_set(profile, '{phone}', to_jsonb(${phone}::text))
          WHERE id = ${account.id} AND "tokenVersion" = ${account.tokenVersion} AND phone = ${account.phone} AND NOT blocked
        `;
        if (!updated) throw contactChangeError('phone_proof_expired', 'Verify your identity again.');
        if (account.technicianId) {
          const others = await transaction.technician.findMany({
            where: { id: { not: account.technicianId } },
            select: { phone: true },
          });
          if (others.some((entry) => phoneDigits(entry.phone) === phoneDigits(phone))) {
            throw contactChangeError('phone_taken', 'This phone number is already in use.');
          }
          await transaction.technician.update({ where: { id: account.technicianId }, data: { phone } });
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2002' || (error.code === 'P2010' && error.meta?.code === '23505'))) {
        throw contactChangeError('phone_taken', 'This phone number is already in use.');
      }
      throw error;
    }
    return { phone };
  }

  private async validatedNewPhone(account: MobileAccount, body: Document) {
    let valid = false;
    try {
      const proof = await this.jwt.verifyAsync<{ sub: string; tokenVersion: number; phone: string; email?: string }>(
        required(body.proof, 'proof'), { audience: PHONE_CHANGE_AUDIENCE },
      );
      valid = proof.sub === account.id && proof.tokenVersion === account.tokenVersion && proof.phone === account.phone &&
        (!proof.email || (proof.email === account.email && this.emailChangeStatus(account).canUseEmail));
    } catch {
      // Missing, invalid and expired proofs all require a fresh identity check.
    }
    if (!valid) throw contactChangeError('phone_proof_expired', 'Verify your identity again.');
    const value = typeof body.phone === 'string' ? body.phone.replace(/[\s()-]/g, '') : '';
    if (!/^\+601(?:[15]\d{8}|[02346789]\d{7})$/.test(value)) {
      throw contactChangeError('phone_invalid', 'Enter a valid Malaysian mobile number.');
    }
    if (phoneDigits(value) === phoneDigits(account.phone)) {
      throw contactChangeError('phone_same', 'Enter a different phone number.');
    }
    return value;
  }

  async login(body: Document, kind: 'customer' | 'worker', register = false) {
    if (body.mode === 'email' && !register) return this.emailLogin(body, kind);
    if (register || body.password) {
      const password = required(body.password, 'password');
      if (Array.from(password).length < 8 || Buffer.byteLength(password) > 72) {
        throw new BadRequestException('Password must be at least 8 characters and at most 72 bytes.');
      }
    }
    const phone = phoneNumber(body.phone);
    if (isLoginSandbox()) {
      if (body.code !== '123456') throw new UnauthorizedException('Invalid verification code.');
    } else {
      await this.verifyOtp(phone, body.code);
    }
    let account = await this.prisma.mobileAccount.findUnique({
      where: { kind_phone: { kind, phone } },
    });
    if (register && account) throw new ConflictException('Phone number already registered.');
    if (!account && kind === 'worker') account = await this.provisionWorker(phone);
    if (!account && kind === 'worker')
      throw new UnauthorizedException('Worker account not registered.');
    if (!account) {
      const center = await this.prisma.businessCenter.findFirst({ where: { status: 'OPEN' } });
      account = await this.prisma.mobileAccount.create({
        data: {
          kind,
          phone,
          passwordHash: body.password
            ? await bcrypt.hash(required(body.password, 'password'), 10)
            : null,
          profile: json({
            name: typeof body.name === 'string' ? body.name : phone,
            phone,
            email: '',
            verified: true,
            memberLevel: { ...text('会员'), 'zh-TW': '會員', en: 'Member', ms: 'Ahli' },
            centerId: String(center?.id ?? ''),
            referralCode: '',
            addressesCount: 0,
            couponsCount: 0,
            favoritesCount: 0,
          }),
        },
      });
    }
    return this.session(account);
  }

  /**
   * 后台已录入师傅档案时，首次登录（短信验证码已验证）自动开通师傅端账号并绑定档案。
   * 这样后台新增师傅后无需再单独建账号，用档案手机号即可登录。
   */
  private async provisionWorker(phone: string): Promise<MobileAccount | null> {
    const target = phoneDigits(phone);
    const technicians = await this.prisma.technician.findMany({
      orderBy: { id: 'asc' },
    });
    let matched = technicians.find((item) => phoneDigits(item.phone) === target);
    if (!matched && isLoginSandbox()) {
      const center = await this.prisma.businessCenter.findFirst({ where: { status: 'OPEN' } });
      matched = await this.prisma.technician.create({
        data: { name: 'Test ' + target.slice(-4), phone, city: center?.city ?? 'Shenzhen', skills: [], rating: 5 },
      });
    }
    // 手机号不在师傅档案中：按未注册处理，引导联系运营
    if (!matched) return null;
    if (['DISABLED', 'PENDING_AUDIT'].includes(matched.status)) {
      throw new UnauthorizedException(
        matched.status === 'DISABLED'
          ? 'This account has been disabled.'
          : 'Your account is pending verification.',
      );
    }
    // 档案已被其它手机号占用时不再自动开通，避免串号
    const bound = await this.prisma.mobileAccount.findUnique({
      where: { technicianId: matched.id },
    });
    if (bound) return null;
    const center = await this.prisma.businessCenter.findFirst({ where: { city: matched.city } });
    const credit = await readCreditSettings(this.prisma);
    try {
      return await this.prisma.mobileAccount.create({
        data: {
          kind: 'worker',
          phone,
          technicianId: matched.id,
          profile: json({
            name: text(matched.name),
            avatarInitial: matched.name.slice(0, 1),
            phone,
            ...workerIdentity(matched.role),
            creditScore: credit.initial,
            todayEarnings: 0,
            verificationLabel: text('Platform partner'),
            skills: matched.skills.map(text),
            centerId: String(center?.id ?? ''),
            stats: {
              todayTasks: 0,
              monthCompleted: 0,
              monthEarnings: 0,
              grabCount: 0,
              rejectCount: 0,
              avgRating: Number(matched.rating),
            },
          }),
        },
      });
    } catch (error) {
      // 并发首登时另一请求已创建账号，直接复用
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return this.prisma.mobileAccount.findUnique({
          where: { kind_phone: { kind: 'worker', phone } },
        });
      }
      throw error;
    }
  }

  private async emailLogin(body: Document, kind: string) {
    const account = await this.prisma.mobileAccount.findUnique({
      where: { email: required(body.email, 'email').toLowerCase() },
    });
    if (
      !account ||
      account.kind !== kind ||
      !account.passwordHash ||
      !(await bcrypt.compare(required(body.password, 'password'), account.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    return this.session(account);
  }

  async session(account: MobileAccount) {
    if (account.blocked) {
      throw new UnauthorizedException('This account has been disabled.');
    }
    const technician = account.kind === 'worker' && account.technicianId
      ? await this.prisma.technician.findUnique({ where: { id: account.technicianId } })
      : null;
    if (account.kind === 'worker' && (!technician || ['DISABLED', 'PENDING_AUDIT'].includes(technician.status))) {
      throw new UnauthorizedException('Worker unavailable.');
    }
    // Mobile sessions stay valid until revoked. Keep expiry checks on previously issued tokens.
    const accessToken = await this.jwt.signAsync(
      { sub: account.id, kind: account.kind, tokenVersion: account.tokenVersion },
      { audience: mobileAudience() },
    );
    const accountProfile = document(account.profile);
    const profile = {
      ...accountProfile,
      id: account.id,
      phone: account.phone,
      email: account.email ?? accountProfile.email ?? '',
    };
    if (account.kind === 'worker') {
      const [earnings, avgRating] = await Promise.all([
        loadWorkboardEarnings(this.prisma, account),
        loadWorkerAverageRating(this.prisma, account.technicianId),
      ]);
      const stats = {
        ...document(accountProfile.stats),
        avgRating,
        ...earnings,
      };
      return {
        accessToken,
        worker: {
          ...profile,
          name: technician?.name ?? accountProfile.name,
          nickname: technician?.name ?? accountProfile.nickname,
          ...(Array.isArray(technician?.skills) ? { skills: technician.skills.map(text) } : {}),
          ...workerIdentity(technician?.role),
          stats,
        },
      };
    }
    return { accessToken, user: profile };
  }

  async authenticate(header?: string) {
    try {
      const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
      const payload = await this.jwt.verifyAsync<{ sub: string; kind: string; tokenVersion: number }>(token, {
        audience: mobileAudience(),
      });
      const account = await this.prisma.mobileAccount.findUnique({ where: { id: payload.sub } });
      if (!account || account.kind !== payload.kind || account.tokenVersion !== payload.tokenVersion) throw new Error('Invalid account');
      if (account.blocked) throw new Error('Account disabled');
      if (account.kind === 'worker') {
        const technician = await this.prisma.technician.findUnique({
          where: { id: account.technicianId ?? -1 },
        });
        if (!technician || ['DISABLED', 'PENDING_AUDIT'].includes(technician.status))
          throw new Error('Worker unavailable');
      }
      return account;
    } catch {
      throw new UnauthorizedException('Please sign in again.');
    }
  }
}
