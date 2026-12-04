import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, MobileAccount } from '@prisma/client';
import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { loadWorkerEarnings } from '../common/utils/worker-earnings';
import { configuredSmsSender } from './ali-sms';
import { Document, document, json, phoneNumber, required, text } from './mobile.utils';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const LOCAL_OTP_CODE = '123456';

function isLocalOtpMode() {
  const mode = process.env.NODE_ENV;
  return mode === 'development' || mode === 'test' ||
    (!mode && process.env.npm_lifecycle_event === 'start:dev');
}

function otpHashInput(code: string) {
  return `${isLocalOtpMode() ? 'local' : 'sms'}:${code}`;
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
    const local = isLocalOtpMode();
    const sendSms = local ? undefined : configuredSmsSender(phone);
    const code = local ? LOCAL_OTP_CODE : String(randomInt(100000, 1000000));
    const hash = await bcrypt.hash(otpHashInput(code), 10);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const cooldownBefore = new Date(now.getTime() - OTP_COOLDOWN_MS);
    const reserved = await this.prisma.$executeRaw`
      INSERT INTO mobile_otps (phone, hash, "expiresAt", attempts, "sentAt")
      VALUES (${phone}, ${hash}, ${expiresAt}, 0, ${now})
      ON CONFLICT (phone) DO UPDATE SET
        hash = EXCLUDED.hash, "expiresAt" = EXCLUDED."expiresAt",
        attempts = 0, "sentAt" = EXCLUDED."sentAt"
      WHERE mobile_otps."sentAt" <= ${cooldownBefore}
    `;
    if (!reserved) {
      throw new BadRequestException('Please wait 60 seconds before requesting another code.');
    }
    try {
      await sendSms?.(code);
    } catch (error) {
      await this.prisma.mobileOtp.deleteMany({ where: { phone, hash } });
      throw error;
    }
    return { success: true, expiresIn: OTP_TTL_MS / 1000, ...(local ? { demoCode: code } : {}) };
  }

  private async verifyOtp(phone: string, code: unknown) {
    const otp = await this.prisma.mobileOtp.findUnique({ where: { phone } });
    if (!otp || otp.expiresAt.getTime() <= Date.now() || otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException('Request a new verification code.');
    }
    const attempt = await this.prisma.mobileOtp.updateMany({
      where: { phone, hash: otp.hash, expiresAt: { gt: new Date() }, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (!attempt.count) throw new UnauthorizedException('Request a new verification code.');
    if (!(await bcrypt.compare(otpHashInput(required(code, 'code')), otp.hash))) {
      throw new UnauthorizedException('Invalid verification code.');
    }
    const consumed = await this.prisma.mobileOtp.deleteMany({ where: { phone, hash: otp.hash } });
    if (!consumed.count) throw new UnauthorizedException('Verification code already used.');
  }

  async login(body: Document, kind: 'customer' | 'worker', register = false) {
    if (body.mode === 'email') return this.emailLogin(body, kind);
    const phone = phoneNumber(body.phone);
    await this.verifyOtp(phone, body.code);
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
            memberLevel: text('Member'),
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
    const matched = technicians.find((item) => phoneDigits(item.phone) === target);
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
    const role = matched.role === 'DESIGNER' ? 'designer' : 'tech';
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
            role,
            roles: [role],
            creditScore: 100,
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
    const accessToken = await this.jwt.signAsync(
      { sub: account.id, kind: account.kind },
      {
        audience: 'homfix-mobile',
        expiresIn: '1d',
      },
    );
    const profile = { ...document(account.profile), id: account.id, phone: account.phone };
    if (account.kind === 'worker') {
      const technician = account.technicianId
        ? await this.prisma.technician.findUnique({ where: { id: account.technicianId } })
        : null;
      const role = technician?.role === 'DESIGNER' ? 'designer' : 'tech';
      // 登录态直接带回本月收入，服务者端「我的」页面无需额外请求
      const earnings = account.technicianId
        ? await loadWorkerEarnings(this.prisma, account)
        : null;
      const stats = {
        ...document(document(account.profile).stats),
        ...(earnings
          ? {
              monthEarnings: earnings.monthEarnings,
              todayEarnings: earnings.todayEarnings,
            }
          : {}),
      };
      return {
        accessToken,
        worker: { ...profile, role, roles: [role], stats },
      };
    }
    return { accessToken, user: profile };
  }

  async authenticate(header?: string) {
    try {
      const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
      const payload = await this.jwt.verifyAsync<{ sub: string; kind: string }>(token, {
        audience: 'homfix-mobile',
      });
      const account = await this.prisma.mobileAccount.findUnique({ where: { id: payload.sub } });
      if (!account || account.kind !== payload.kind) throw new Error('Invalid account');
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
