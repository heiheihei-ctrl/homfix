import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { document, json, required, type Document } from '../../mobile/mobile.utils';

export const MATERIAL_CATEGORY_MODULE = 'material-categories';
const MATERIALS = 'materials';
const CATEGORY_SEED_MARKER = 'homfix-material-categories-initialized';
const MAX_CATEGORY_CODE_LENGTH = 40;
const MAX_CATEGORY_NAME_LENGTH = 80;

export async function initializeMaterialCategories(db: Prisma.TransactionClient) {
  if (await db.managementRecord.findUnique({ where: { id: CATEGORY_SEED_MARKER } })) return;
  const marker = await db.managementRecord.createMany({
    data: [{ id: CATEGORY_SEED_MARKER, module: 'material-catalog-meta', data: {} }],
    skipDuplicates: true,
  });
  if (!marker.count) return;
  const materials = await db.managementRecord.findMany({ where: { module: MATERIALS } });
  const names = [
    ...new Set(
      materials
        .map((row) => document(row.data).category)
        .filter((name): name is string => typeof name === 'string' && name.length > 0),
    ),
  ].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const categories = await db.managementRecord.findMany({
    where: { module: MATERIAL_CATEGORY_MODULE },
  });
  const ids = new Map(categories.map((row) => [document(row.data).name, row.id]));
  const usedCodes = new Set(categories.map((row) => document(row.data).code));

  let nextCode = 1;
  for (const name of names) {
    if (ids.has(name)) continue;
    let code: string;
    do {
      code = 'MC-' + String(nextCode++).padStart(3, '0');
    } while (usedCodes.has(code));
    const row = await db.managementRecord.create({
      data: { module: MATERIAL_CATEGORY_MODULE, data: json({ code, name }) },
    });
    ids.set(name, row.id);
    usedCodes.add(code);
  }
  for (const row of materials) {
    const data = document(row.data);
    const categoryId = ids.get(data.category);
    if (!data.categoryId && categoryId) {
      await db.managementRecord.update({
        where: { id: row.id },
        data: { data: json({ ...data, categoryId }) },
      });
    }
  }
}

export async function resolveMaterialCategory(db: Prisma.TransactionClient, data: Document) {
  const id = required(data.categoryId, '材料分类');
  const row = await db.managementRecord.findFirst({
    where: { id, module: MATERIAL_CATEGORY_MODULE },
  });
  const category = document(row?.data).name;
  if (typeof category !== 'string' || !category) {
    throw new BadRequestException('请选择有效的材料分类');
  }
  return { categoryId: id, category };
}

export async function materialCategoryFields(
  db: Prisma.TransactionClient,
  data: Document,
  id?: string,
) {
  const code = required(data.code, '编号').toUpperCase();
  const name = required(data.name, '分类名称（中文）');
  const nameEn = required(data.nameEn, '分类名称（英文）');
  const nameMs = required(data.nameMs, '分类名称（马来文）');
  if (
    code.length > MAX_CATEGORY_CODE_LENGTH ||
    [name, nameEn, nameMs].some((label) => label.length > MAX_CATEGORY_NAME_LENGTH)
  ) {
    throw new BadRequestException('编号或分类名称过长');
  }
  const rows = await db.managementRecord.findMany({
    where: { module: MATERIAL_CATEGORY_MODULE, ...(id ? { id: { not: id } } : {}) },
  });
  if (
    rows.some((row) => {
      const entry = document(row.data);
      return entry.code === code || entry.name === name;
    })
  ) {
    throw new ConflictException('材料分类编号或名称已存在');
  }
  const nameZhTw = typeof data.nameZhTw === 'string' ? data.nameZhTw.trim() : '';
  if (nameZhTw.length > MAX_CATEGORY_NAME_LENGTH) throw new BadRequestException('Category name is too long.');
  return { code, name, nameEn, nameMs, nameZhTw };
}

export async function categoryNames(db: Prisma.TransactionClient) {
  const rows = await db.managementRecord.findMany({ where: { module: MATERIAL_CATEGORY_MODULE } });
  return new Map(rows.map((row) => [row.id, document(row.data).name]));
}
