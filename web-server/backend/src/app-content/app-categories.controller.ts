import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Put,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { Roles } from '../common/decorators/roles.decorator';
import {
  categoryName,
  readManagedCategories,
} from '../common/utils/app-categories';
import { PrismaService } from '../prisma/prisma.service';

/** App 首页宫格 / 分类页导航使用的服务分类，存于 mobile_content.categories */
const CONTENT_KEY = 'categories';
const ID_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;
const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;
const IMAGE_PREFIX = /^(https?:\/\/|data:image\/|\/)/i;
const MAX_IMAGE_CHARS = 1_500_000;
const LOCALES = ['zh', 'zh-TW', 'en', 'ms'] as const;
const MAX_CATEGORIES = 20;

export interface AppCategory {
  id: string;
  name: Record<(typeof LOCALES)[number], string>;
  /** 分类编号，如 CAT001 */
  code: string;
  /** 小图标 emoji，如 🔧 */
  emoji: string;
  /** 排序权重，越小越靠前 */
  sort: number;
  /** 是否在 App 首页宫格展示 */
  visible: boolean;
  /** 是否放在首页金刚区第一排（大图标），最多 5 个 */
  primary: boolean;
  /** 上级大分类的标识；为空表示一级分类（分类页左侧的大分类） */
  parentId: string;
  /** 是否启用；禁用后 App 端不再下发 */
  enabled: boolean;
  /** 后台上传的图标图片（data URL 或 https 地址） */
  imageUrl: string;
  /** 后台上传的分类详情页顶部横幅，为空时 App 使用默认渐变头图 */
  bannerUrl: string;
  /** 兼容旧数据：没有图片时 App 用图标名兜底 */
  icon: string;
  color: string;
}

function localized(value: unknown, field: string): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(`${field} 必须包含简体中文、繁体中文、英文和马来文名称`);
  }
  const source = value as Record<string, unknown>;
  const picked = LOCALES.reduce<Record<string, string>>((acc, locale) => {
    const text = source[locale];
    acc[locale] = typeof text === 'string' ? text.trim() : '';
    return acc;
  }, {});
  if (!picked.zh) throw new BadRequestException(`${field} 的中文名称不能为空`);
  return LOCALES.reduce<Record<string, string>>((acc, locale) => {
    acc[locale] = picked[locale] || picked.zh;
    return acc;
  }, {});
}

function parseCategory(
  value: unknown,
  index: number,
): Omit<AppCategory, 'id'> & { id?: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(`第 ${index + 1} 个分类格式不正确`);
  }
  const source = value as Record<string, unknown>;
  const rawId = typeof source.id === 'string' ? source.id.trim() : '';
  if (rawId && !ID_PATTERN.test(rawId)) {
    throw new BadRequestException(
      `第 ${index + 1} 个分类的标识需为小写字母/数字/短横线`,
    );
  }
  const name = localized(
    source.name,
    `第 ${index + 1} 个分类的名称`,
  ) as AppCategory['name'];

  const imageUrl =
    typeof source.imageUrl === 'string' ? source.imageUrl.trim() : '';
  if (imageUrl && !IMAGE_PREFIX.test(imageUrl)) {
    throw new BadRequestException(
      `「${name.zh}」的图标需上传图片或填写图片地址`,
    );
  }
  if (imageUrl.length > MAX_IMAGE_CHARS) {
    throw new BadRequestException(
      `「${name.zh}」的图标文件太大，请换一张小一点的图片`,
    );
  }

  const bannerUrl =
    typeof source.bannerUrl === 'string' ? source.bannerUrl.trim() : '';
  if (bannerUrl && !IMAGE_PREFIX.test(bannerUrl)) {
    throw new BadRequestException(
      `「${name.zh}」的顶部横幅需上传图片或填写图片地址`,
    );
  }
  if (bannerUrl.length > MAX_IMAGE_CHARS) {
    throw new BadRequestException(
      `「${name.zh}」的顶部横幅文件太大，请换一张小一点的图片`,
    );
  }

  const icon = typeof source.icon === 'string' ? source.icon.trim() : '';
  const color =
    typeof source.color === 'string' && HEX_PATTERN.test(source.color.trim())
      ? source.color.trim()
      : '#EFF8F2';

  const code =
    typeof source.code === 'string' ? source.code.trim().slice(0, 16) : '';
  const emoji =
    typeof source.emoji === 'string' ? source.emoji.trim().slice(0, 8) : '';
  const rawSort = Number(source.sort);
  const sort =
    Number.isFinite(rawSort) && rawSort >= 0 ? Math.round(rawSort) : index + 1;
  const visible = source.visible !== false;
  const enabled = source.enabled !== false;
  const primary = source.primary === true;
  const parentId =
    typeof source.parentId === 'string' ? source.parentId.trim() : '';

  return {
    id: rawId || undefined,
    name,
    code,
    emoji,
    sort,
    visible,
    primary,
    parentId,
    enabled,
    imageUrl,
    bannerUrl,
    icon,
    color,
  };
}

/**
 * 老分类数据没有编号 / 排序 / 开关字段，读取时按顺序补齐默认值，
 * 保证后台列表第一屏就能看到「编号、排序权重、首页展示、状态」。
 */
function withDefaults(
  item: AppCategory,
  index: number,
  usedCodes: Set<string>,
): AppCategory {
  let code = item.code;
  if (!code || usedCodes.has(code)) {
    let seq = index + 1;
    do {
      code = `CAT${String(seq).padStart(3, '0')}`;
      seq += 1;
    } while (usedCodes.has(code));
  }
  usedCodes.add(code);
  const sort = Number(item.sort);
  return {
    ...item,
    code,
    emoji: item.emoji ?? '',
    sort: Number.isFinite(sort) && sort >= 0 ? Math.round(sort) : index + 1,
    visible: item.visible !== false,
    enabled: item.enabled !== false,
    primary: item.primary === true,
    parentId: item.parentId ?? '',
    imageUrl: item.imageUrl ?? '',
    bannerUrl: item.bannerUrl ?? '',
    icon: item.icon ?? '',
    color: item.color ?? '#EFF8F2',
  };
}

/** 生成一个不与现有分类冲突的标识 */
function nextId(used: Set<string>): string {
  for (;;) {
    const id = `c${randomBytes(4).toString('hex')}`;
    if (!used.has(id)) return id;
  }
}

@Controller('app-categories')
export class AppCategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  /** 分类列表：服务项目页需要读取，登录后即可访问 */
  @Get()
  async list() {
    const entry = await this.prisma.mobileContent.findUnique({
      where: { key: CONTENT_KEY },
    });
    const items = Array.isArray(entry?.value)
      ? (entry?.value as unknown[])
      : [];
    const usedCodes = new Set<string>();
    return {
      items: items.map((item, index) =>
        withDefaults(item as AppCategory, index, usedCodes),
      ),
    };
  }

  /** 保存分类图标：浏览器端已压缩，这里落盘并返回可直接访问的地址 */
  @Roles(Role.admin, Role.manager)
  @Post('icon')
  async uploadIcon(@Body() body: { dataUrl?: string }) {
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl : '';
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl,
    );
    if (!match) throw new BadRequestException('请上传 PNG / JPG / WEBP 图片');
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      throw new BadRequestException('图片不能超过 2MB');
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const folder = join(process.cwd(), 'uploads', 'categories');
    await mkdir(folder, { recursive: true });
    const name = `${randomBytes(8).toString('hex')}.${ext}`;
    await writeFile(join(folder, name), buffer);
    return { url: `/uploads/categories/${name}` };
  }

  @Roles(Role.admin, Role.manager)
  @Put()
  async save(@Body() body: { items?: unknown }) {
    const raw = body?.items;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new BadRequestException('至少保留一个分类');
    }
    if (raw.length > MAX_CATEGORIES) {
      throw new BadRequestException(`分类最多 ${MAX_CATEGORIES} 个`);
    }

    const used = new Set<string>();
    const usedCodes = new Set<string>();
    const items: AppCategory[] = raw
      .map(parseCategory)
      .map((item, index) => {
        const id = item.id ?? nextId(used);
        if (used.has(id)) throw new BadRequestException('分类标识不能重复');
        used.add(id);
        // 编号只用于后台展示：老分类保留原编号，新分类按 CAT001 递增补齐
        let code = item.code;
        if (!code || usedCodes.has(code)) {
          let seq = index + 1;
          do {
            code = `CAT${String(seq).padStart(3, '0')}`;
            seq += 1;
          } while (usedCodes.has(code));
        }
        usedCodes.add(code);
        return {
          id,
          name: item.name,
          code,
          emoji: item.emoji,
          sort: item.sort,
          visible: item.visible,
          primary: item.primary,
          parentId: item.parentId,
          enabled: item.enabled,
          imageUrl: item.imageUrl,
          bannerUrl: item.bannerUrl,
          icon: item.icon,
          color: item.color,
        };
      })
      .sort((a, b) => a.sort - b.sort);

    // 分类页最多两级：一级是大分类，二级挂在某个一级分类下
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const item of items) {
      if (!item.parentId) continue;
      if (item.parentId === item.id) {
        throw new BadRequestException(
          `「${item.name.zh}」不能作为自己的上级分类`,
        );
      }
      const parent = byId.get(item.parentId);
      if (!parent) {
        throw new BadRequestException(
          `「${item.name.zh}」的上级分类不存在，请重新选择`,
        );
      }
      if (parent.parentId) {
        throw new BadRequestException(
          '分类最多支持两级，请选择一级分类作为上级',
        );
      }
    }

    if (items.filter((item) => item.primary).length > 5) {
      throw new BadRequestException('金刚区第一排最多 5 个分类');
    }
    const primaryChild = items.find((item) => item.primary && item.parentId);
    if (primaryChild) {
      throw new BadRequestException(
        `「${primaryChild.name.zh}」是二级分类，不能设为金刚区大图标`,
      );
    }

    // 仍被服务项目引用的分类不允许删除，避免服务项目的分类变成孤儿
    const [existing, grouped] = await Promise.all([
      readManagedCategories(this.prisma),
      this.prisma.serviceItem.groupBy({
        by: ['categoryId'],
        where: { categoryId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const blocked = grouped
      .filter((row) => row.categoryId && !used.has(row.categoryId))
      .map((row) => {
        const id = row.categoryId as string;
        const name = categoryName(
          existing.find((category) => category.id === id),
          id,
        );
        return `${name}（${row._count._all} 个服务项目）`;
      });
    if (blocked.length > 0) {
      throw new BadRequestException(
        `以下分类下仍有服务项目，请先在「服务项目」中调整分类：${blocked.join('、')}`,
      );
    }

    await this.prisma.mobileContent.upsert({
      where: { key: CONTENT_KEY },
      create: {
        key: CONTENT_KEY,
        value: items as unknown as Prisma.InputJsonValue,
      },
      update: { value: items as unknown as Prisma.InputJsonValue },
    });
    return { items };
  }
}
