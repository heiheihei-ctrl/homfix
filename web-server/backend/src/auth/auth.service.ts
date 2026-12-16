import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { LoginDto } from './dto/login.dto';
import type { JwtPayload } from './strategies/jwt.strategy';

export interface AuthUser {
  id: number;
  username: string;
  role: Role;
  businessCenterId: number | null;
  businessCenterName: string | null;
  city: string | null;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /** 用户名密码登录，成功后签发 JWT */
  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username.trim() },
      include: { businessCenter: true },
    });

    // 统一提示，避免暴露用户名是否存在
    const valid = user ? await bcrypt.compare(dto.password, user.password) : false;
    if (!user || !valid) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    if (user.role === Role.branch && !user.businessCenterId) {
      throw new UnauthorizedException('该账号尚未绑定业务中心，请联系管理员');
    }

    if (user.mustChangePassword) {
      if (!dto.newPassword) {
        throw new BadRequestException({ code: 'password_change_required', message: '首次登录请设置新密码' });
      }
      if (dto.newPassword.trim().length < 8 || Buffer.byteLength(dto.newPassword) > 72 ||
          await bcrypt.compare(dto.newPassword, user.password)) {
        throw new BadRequestException('请设置与初始密码不同的新密码，至少 8 位且不超过 72 字节');
      }
      const changed = await this.prisma.user.updateMany({
        where: { id: user.id, tokenVersion: user.tokenVersion, mustChangePassword: true },
        data: {
          password: await bcrypt.hash(dto.newPassword, 10),
          tokenVersion: { increment: 1 },
          mustChangePassword: false,
        },
      });
      if (!changed.count) throw new UnauthorizedException('账号已更新，请重新登录');
      user.tokenVersion++;
    }
    const payload: JwtPayload = { sub: user.id, username: user.username, role: user.role, tokenVersion: user.tokenVersion };

    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
      user: toAuthUser(user),
    };
  }

  /** 查询当前登录用户（用于刷新页面后校验 Token 是否仍然有效） */
  async profile(userId: number): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { businessCenter: true },
    });
    if (!user) {
      throw new UnauthorizedException('账号不存在或已被禁用');
    }
    return toAuthUser(user);
  }
}

function toAuthUser(user: {
  id: number;
  username: string;
  role: Role;
  businessCenterId: number | null;
  businessCenter: { name: string; city: string } | null;
}): AuthUser {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    businessCenterId: user.businessCenterId,
    businessCenterName: user.businessCenter?.name ?? null,
    city: user.businessCenter?.city ?? null,
  };
}
