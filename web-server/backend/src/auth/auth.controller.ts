import { Body, Controller, Get, HttpCode, HttpStatus, Ip, Post } from '@nestjs/common';
import { AuthService, type LoginResult } from './auth.service';
import { RateLimitService } from './rate-limit.service';
import { LoginDto } from './dto/login.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly limits: RateLimitService) {}

  /** 登录：POST /api/auth/login */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Ip() ip: string): Promise<LoginResult> {
    return this.limits.login(ip, 'admin:' + dto.username.trim(), () => this.authService.login(dto));
  }

  /** 当前登录用户信息：GET /api/auth/profile */
  @Get('profile')
  profile(@CurrentUser() user: AuthenticatedUser): Promise<LoginResult['user']> {
    return this.authService.profile(user.id);
  }
}
