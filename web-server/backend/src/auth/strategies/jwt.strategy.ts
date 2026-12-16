import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

export interface JwtPayload {
  sub: number;
  tokenVersion: number;
  username: string;
  role: Role;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  /** 每次请求校验 Token 后回查用户，保证角色变更/删号后立即失效 */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (typeof payload.sub !== 'number') {
      throw new UnauthorizedException('Invalid admin session.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { businessCenter: true },
    });
    if (!user || user.mustChangePassword || payload.tokenVersion !== user.tokenVersion || payload.role !== user.role) {
      throw new UnauthorizedException('登录状态已失效，请重新登录');
    }
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      businessCenterId: user.businessCenterId,
      businessCenterName: user.businessCenter?.name ?? null,
      city: user.businessCenter?.city ?? null,
    };
  }
}
