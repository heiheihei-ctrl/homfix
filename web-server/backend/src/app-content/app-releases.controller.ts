import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Header,
  HttpCode, HttpStatus, Param, Post, Query,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';

const VERSION_PATTERN = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

function versionKey(version: unknown): string {
  if (typeof version !== 'string' || !VERSION_PATTERN.test(version)) {
    throw new BadRequestException('版本号格式应为 1.2.3，每段最多六位');
  }
  return version.split('.').map((part) => part.padStart(6, '0')).join('.');
}

function releasePrefix(app: string, platform: string): string {
  if (!['user', 'worker'].includes(app) || !['android', 'ios'].includes(platform)) {
    throw new BadRequestException('无效的 App 或平台');
  }
  return `app_release:${app}:${platform}:`;
}

function downloadUrl(platform: string, input: unknown): string {
  const url = typeof input === 'string' && input.length <= 2048 ? URL.parse(input) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    throw new BadRequestException('请填写有效的 HTTPS 更新链接');
  }
  if (platform === 'ios' && (url.host !== 'apps.apple.com' || !/\/id\d+\/?$/.test(url.pathname))) {
    throw new BadRequestException('请填写 App Store 应用链接');
  }
  return url.href;
}

@Controller('app-releases')
export class AppReleasesController {
  constructor(private readonly prisma: PrismaService) {}

  @Roles(Role.admin)
  @Get()
  async list() {
    const rows = await this.prisma.mobileContent.findMany({
      where: { key: { startsWith: 'app_release:' } },
      orderBy: { key: 'desc' },
    });
    return rows.map(({ value }) => value);
  }

  @Roles(Role.admin)
  @Post(':app/:platform')
  async publish(
    @Param('app') app: string,
    @Param('platform') platform: string,
    @Body() body: { version?: unknown; url?: unknown; notes?: unknown; sha256?: unknown },
  ) {
    const prefix = releasePrefix(app, platform);
    const key = prefix + versionKey(body?.version);
    const url = downloadUrl(platform, body?.url);
    if (typeof body.notes !== 'string' || !body.notes.trim() || body.notes.length > 1000) {
      throw new BadRequestException('请填写 1–1000 字的更新说明');
    }
    const sha256 = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : '';
    if (platform === 'android' && !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new BadRequestException('请填写 APK 的 64 位 SHA-256 十六进制摘要');
    }
    const value = {
      ...(platform === 'android' ? { sha256 } : {}),
      app, platform, version: String(body.version), url,
      notes: body.notes.trim(), publishedAt: new Date().toISOString(),
    };
    try {
      await this.prisma.$transaction(async (tx) => {
        const latest = await tx.mobileContent.findFirst({
          where: { key: { startsWith: prefix } },
          orderBy: { key: 'desc' },
        });
        if (latest && key <= latest.key) {
          throw new ConflictException('发布版本必须高于当前版本');
        }
        await tx.mobileContent.create({ data: { key, value } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('该版本已发布');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('另一版本正在发布，请重试');
      }
      throw error;
    }
    return value;
  }

  @Roles(Role.admin)
  @Delete(':app/:platform/:version')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('app') app: string,
    @Param('platform') platform: string,
    @Param('version') version: string,
  ): Promise<void> {
    const key = releasePrefix(app, platform) + versionKey(version);
    await this.prisma.mobileContent.deleteMany({ where: { key } });
  }

  @Public()
  @Header('Cache-Control', 'no-store')
  @Get(':app/:platform/latest')
  async latest(
    @Param('app') app: string,
    @Param('platform') platform: string,
    @Query('version') version: string,
  ) {
    const prefix = releasePrefix(app, platform);
    const currentKey = prefix + versionKey(version);
    const row = await this.prisma.mobileContent.findFirst({
      where: { key: { startsWith: prefix, gt: currentKey } },
      orderBy: { key: 'desc' },
    });
    const release = row?.value ?? null;
    // Never advertise legacy APKs without an integrity check, even to older clients.
    if (platform === 'android' && (!release || typeof release !== 'object' ||
        Array.isArray(release) || typeof release.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(release.sha256))) return { release: null };
    return { release };
  }
}
