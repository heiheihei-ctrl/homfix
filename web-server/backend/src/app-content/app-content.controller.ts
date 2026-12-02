import { BadRequestException, Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';

/** 移动端首页可配置内容的白名单键，避免后台误写其他 App 数据 */
const ALLOWED_KEYS = ['home_banner'] as const;
const KEY_PATTERN = /^[a-z][a-z0-9_]{1,40}$/;

type AllowedKey = (typeof ALLOWED_KEYS)[number];

function assertKey(key: string): AllowedKey {
  if (!KEY_PATTERN.test(key)) throw new BadRequestException('非法的内容键');
  const allowed = ALLOWED_KEYS.find((item) => item === key);
  if (!allowed) throw new BadRequestException('该内容不支持在后台配置');
  return allowed;
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

@Roles(Role.admin, Role.manager)
@Controller('app-content')
export class AppContentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':key')
  async read(@Param('key') key: string) {
    const entry = await this.prisma.mobileContent.findUnique({ where: { key: assertKey(key) } });
    return { key, value: entry?.value ?? null };
  }

  @Put(':key')
  async save(@Param('key') key: string, @Body() body: { value?: unknown }) {
    const target = assertKey(key);
    const value = body?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('内容必须为对象');
    }
    await this.prisma.mobileContent.upsert({
      where: { key: target },
      create: { key: target, value: asJson(value) },
      update: { value: asJson(value) },
    });
    return { key: target, value };
  }
}
