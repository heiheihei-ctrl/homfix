import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Header,
  Headers, HttpCode, HttpStatus, Param, Post, Query,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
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

const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const APK_ORIGIN = 'https://101.96.217.132:18443';

// Some installed builds require this metadata. Only access our fixed download
// origin, never an arbitrary URL or redirect supplied in the release form.
async function hostedApkDigest(filename: string): Promise<string | undefined> {
  const response = await fetch(`${APK_ORIGIN}/uploads/apk/${filename}`, {
    redirect: 'error',
    signal: AbortSignal.timeout(90_000),
  });
  const size = Number(response.headers.get('content-length'));
  if (response.status !== 200 || !response.body || !Number.isSafeInteger(size) ||
      size < 4 || size > 512 * 1024 * 1024) {
    await response.body?.cancel();
    return;
  }
  const hash = createHash('sha256');
  const signature = Buffer.alloc(4);
  let bytes = 0;
  for await (const chunk of response.body) {
    if (bytes < 4) signature.set(chunk.subarray(0, 4 - bytes), bytes);
    bytes += chunk.length;
    if (bytes > size) return;
    hash.update(chunk);
  }
  if (bytes === size && signature.readUInt32BE() === 0x504b0304) return hash.digest('hex');
}

async function apkDigest(input: unknown, url: string, host?: string): Promise<string | undefined> {
  if (input != null) {
    if (typeof input !== 'string' || (input.trim() && !SHA256_PATTERN.test(input.trim()))) {
      throw new BadRequestException('请填写 APK 的 64 位 SHA-256 十六进制摘要');
    }
    if (input.trim()) return input.trim().toLowerCase();
  }

  const target = new URL(url);
  const filename = /^\/uploads\/apk\/([\w.-]+\.apk)$/i.exec(target.pathname)?.[1];
  if (!filename || target.search || target.hash) return;
  if (host && URL.parse(`https://${host}`)?.hostname === target.hostname) {
    try {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(join(process.cwd(), 'uploads', 'apk', filename))) {
        hash.update(chunk);
      }
      return hash.digest('hex');
    } catch {
      // The APK may be served by a separate web server.
    }
  }
  if (target.origin === APK_ORIGIN) return hostedApkDigest(filename).catch(() => undefined);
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
    @Headers('host') host?: string,
  ) {
    const prefix = releasePrefix(app, platform);
    const key = prefix + versionKey(body?.version);
    const url = downloadUrl(platform, body?.url);
    if (typeof body.notes !== 'string' || !body.notes.trim() || body.notes.length > 1000) {
      throw new BadRequestException('请填写 1–1000 字的更新说明');
    }
    const sha256 = platform === 'android' ? await apkDigest(body.sha256, url, host) : undefined;
    const value = {
      ...(sha256 ? { sha256 } : {}),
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
    if (platform === 'android' && release !== null) {
      if (typeof release !== 'object' || Array.isArray(release) ||
          typeof release.url !== 'string' || !release.url.startsWith('https://') ||
          (release.sha256 !== undefined &&
            (typeof release.sha256 !== 'string' || !SHA256_PATTERN.test(release.sha256)))) {
        return { release: null };
      }
    }
    return { release };
  }
}
