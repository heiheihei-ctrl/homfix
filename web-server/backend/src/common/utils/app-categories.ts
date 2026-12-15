import { ServiceCategory } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';

/** 「分类管理」保存的分类（mobile_content.categories） */
export interface ManagedCategory {
  id: string;
  name: Record<string, string>;
  color: string;
}

const CONTENT_KEY = 'categories';
const DEFAULT_COLOR = '#EFF8F2';

/** 旧分类枚举 → 分类管理标识，保持与 App 端历史映射一致 */
export const LEGACY_CATEGORY_ID: Record<ServiceCategory, string> = {
  AIRCON: 'repair',
  APPLIANCE: 'repair',
  PLUMBING: 'electrical',
  ELECTRICAL: 'electrical',
  CLEANING: 'cleaning',
  FURNITURE: 'furniture',
};

/** 分类管理标识 → 历史分类枚举（订单仍按枚举存储） */
const LEGACY_BY_CATEGORY_ID: Record<string, ServiceCategory> = {
  repair: ServiceCategory.APPLIANCE,
  furniture: ServiceCategory.FURNITURE,
  installation: ServiceCategory.FURNITURE,
  drain: ServiceCategory.PLUMBING,
  locksmith: ServiceCategory.FURNITURE,
  appliance: ServiceCategory.APPLIANCE,
  doors: ServiceCategory.FURNITURE,
  moving: ServiceCategory.FURNITURE,
  cleaning: ServiceCategory.CLEANING,
  inspection: ServiceCategory.FURNITURE,
  renovation: ServiceCategory.FURNITURE,
  electrical: ServiceCategory.ELECTRICAL,
  socket: ServiceCategory.ELECTRICAL,
  lighting: ServiceCategory.ELECTRICAL,
};

export const LEGACY_CATEGORY_LABEL: Record<ServiceCategory, string> = {
  AIRCON: '空调',
  PLUMBING: '水电',
  ELECTRICAL: '电工',
  CLEANING: '保洁',
  FURNITURE: '木工 / 翻新',
  APPLIANCE: '家电',
};

/** 读取分类管理里的分类，只保留合法条目并兼容旧数据缺少字段 */
export async function readManagedCategories(prisma: PrismaService): Promise<ManagedCategory[]> {
  const entry = await prisma.mobileContent.findUnique({ where: { key: CONTENT_KEY } });
  const raw = Array.isArray(entry?.value) ? (entry.value as unknown[]) : [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const source = item as Record<string, unknown>;
    const id = typeof source.id === 'string' ? source.id.trim() : '';
    if (!id) return [];
    const rawName =
      source.name && typeof source.name === 'object' && !Array.isArray(source.name)
        ? (source.name as Record<string, unknown>)
        : {};
    const name = Object.fromEntries(
      Object.entries(rawName)
        .filter(([, value]) => typeof value === 'string')
        .map(([locale, value]) => [locale, value as string]),
    );
    const color = typeof source.color === 'string' && source.color ? source.color : DEFAULT_COLOR;
    return [{ id, name, color }];
  });
}

/** 分类展示名：优先中文，其次英文/马来文，最后退回标识 */
export function categoryName(category: ManagedCategory | undefined, id: string): string {
  if (!category) return id;
  return category.name.zh || category.name.en || category.name.ms || id;
}

/** 服务项目上的分类标识 → 订单使用的历史枚举 */
export function legacyCategoryOf(categoryId: string | null | undefined): ServiceCategory {
  return (categoryId && LEGACY_BY_CATEGORY_ID[categoryId]) || ServiceCategory.FURNITURE;
}
