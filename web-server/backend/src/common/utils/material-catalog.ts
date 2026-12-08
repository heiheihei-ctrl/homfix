import { BadRequestException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { Document, document, json, localizedRecordField, money, records, required } from '../../mobile/mobile.utils';
import { MATERIAL_CATEGORY_MODULE, resolveMaterialCategory } from './material-categories';
import { orderServiceSkills } from './order-skills';
import { normalizeSkillList, validateSkillSelection } from './skills';

export const MATERIAL_MODULE = 'materials';
const SEED_MARKER = 'homfix-material-catalog-initialized';
const ALL_SKILLS = '*';
const MAX_LINES = 30;
const MAX_QUANTITY = 999;

const CATEGORY_SKILLS: Record<Order['category'], string[]> = {
  AIRCON: ['空调'],
  PLUMBING: ['水电'],
  ELECTRICAL: ['电工'],
  CLEANING: ['保洁'],
  FURNITURE: ['木工', '家具'],
  APPLIANCE: ['家电'],
};

const seedVendors = new Map([
  ['空调配件', ['岚川', '深湾制冷配件']],
  ['给排水', ['澄桥', '深湾水暖五金']],
  ['电气', ['维岸', '茂港电料']],
  ['家电配件', ['宁汐', '芝岭家电配件']],
  ['家具五金', ['榆丸', '青桥家具五金']],
  ['门锁五金', ['钧扣', '青桥家具五金']],
  ['清洁耗材', ['蓝号', '湾林清洁用品']],
  ['墙面涂装', ['稻原', '云埔建材']],
  ['铺贴防水', ['石津', '云埔建材']],
  ['搬家包装', ['蒲盒', '柏坳包装']],
  ['软装', ['巾沐', '栖湾软装']],
]);

const seed = [
  ['ac-copper', 'main', '空调配件', '空调铜管', '6.35 mm', '米', ['空调'], 11, 18],
  ['ac-drain', 'aux', '空调配件', '冷凝水排水软管', '16 mm', '米', ['空调'], 1.5, 3],
  ['ac-insulation', 'aux', '空调配件', '铜管保温套', '6 mm', '米', ['空调'], 1.8, 3.5],
  ['ac-bracket', 'main', '空调配件', '室外机安装支架', '按机型匹配', '套', ['空调'], 26, 45],
  ['pipe-ppr', 'main', '给排水', 'PPR 水管', 'DN20', '米', ['水电'], 2.4, 4.5],
  ['pipe-valve', 'main', '给排水', '角阀', 'G1/2', '个', ['水电'], 9, 16],
  ['pipe-trap', 'main', '给排水', '水槽下水组件', '按口径匹配', '套', ['水电'], 14, 24],
  ['pipe-tape', 'aux', '给排水', '生料带', '通用', '卷', ['水电'], 1.1, 2.5],
  ['power-socket', 'main', '电气', '五孔插座', '86 型', '个', ['电工', '水电'], 5.5, 10],
  ['power-breaker', 'main', '电气', '小型断路器', '按回路选型', '个', ['电工'], 11, 19],
  ['power-wire', 'main', '电气', '铜芯电线', '2.5 mm²', '米', ['电工'], 1.7, 3],
  ['power-tape', 'aux', '电气', '电工绝缘胶带', '通用', '卷', ['电工', '水电'], 1.8, 3.5],
  ['washer-valve', 'main', '家电配件', '洗衣机进水阀', '按机型匹配', '个', ['家电'], 22, 38],
  ['washer-pump', 'main', '家电配件', '洗衣机排水泵', '按机型匹配', '个', ['家电'], 32, 55],
  ['washer-hose', 'aux', '家电配件', '洗衣机连接软管', '按口径匹配', '根', ['家电', '水电'], 7, 13],
  ['furniture-hinge', 'main', '家具五金', '柜门缓冲铰链', '35 mm', '个', ['木工', '家具'], 3, 5.5],
  ['furniture-rail', 'main', '家具五金', '抽屉滑轨', '按长度选型', '副', ['木工', '家具'], 10, 18],
  ['furniture-screw', 'aux', '家具五金', '木螺钉', '4 × 30 mm', '包', ['木工', '家具'], 2.2, 4],
  ['lock-cylinder', 'main', '门锁五金', '门锁锁芯', '按门厚匹配', '个', ['锁具'], 17, 30],
  ['lock-body', 'main', '门锁五金', '门锁锁体', '按孔距匹配', '套', ['锁具'], 27, 46],
  ['lock-lubricant', 'aux', '门锁五金', '锁具干性润滑剂', '通用', '瓶', ['锁具'], 6, 11],
  ['clean-detergent', 'aux', '清洁耗材', '中性清洁剂', '通用', '瓶', ['保洁'], 8, 14],
  ['clean-cloth', 'aux', '清洁耗材', '超细纤维清洁布', '通用', '块', ['保洁'], 2.2, 4],
  ['paint-wall', 'main', '墙面涂装', '内墙乳胶漆', '按色号选型', '桶', ['油漆'], 48, 78],
  ['paint-putty', 'aux', '墙面涂装', '内墙腻子', '通用', '袋', ['油漆', '泥水'], 16, 26],
  ['tile-ceramic', 'main', '铺贴防水', '墙地砖', '按规格匹配', '片', ['泥水', '空间设计'], 5, 9],
  ['tile-adhesive', 'aux', '铺贴防水', '瓷砖胶', '按基层选型', '袋', ['泥水'], 18, 30],
  ['tile-grout', 'aux', '铺贴防水', '填缝剂', '按缝宽选型', '袋', ['泥水'], 9, 16],
  ['move-carton', 'main', '搬家包装', '搬家纸箱', '五层瓦楞', '个', ['搬家'], 3.2, 5.5],
  ['move-wrap', 'aux', '搬家包装', '气泡膜', '通用', '卷', ['搬家'], 14, 24],
  ['decor-curtain', 'main', '软装', '窗帘布料', '按样品选型', '米', ['软装设计', '空间设计'], 22, 36],
  ['decor-rail', 'main', '软装', '窗帘轨道', '按长度选型', '米', ['软装设计', '木工'], 12, 21],
] as const;

export async function initializeMaterialCatalog(db: Prisma.TransactionClient) {
  if (await db.managementRecord.findUnique({ where: { id: SEED_MARKER } })) return;
  const marker = await db.managementRecord.createMany({
    data: [{ id: SEED_MARKER, module: 'material-catalog-meta', data: {} }],
    skipDuplicates: true,
  });
  if (!marker.count) return;
  await db.managementRecord.createMany({
    skipDuplicates: true,
    data: seed.map(([id, kind, category, name, model, unit, skills, purchasePrice, salePrice]) => {
      const [brand, supplier] = seedVendors.get(category) ?? [];
      return {
        id: 'material-' + id,
        module: MATERIAL_MODULE,
        data: json({
          kind, category, name, model, unit, skills, brand, supplier, purchasePrice, salePrice,
          status: 'enabled',
        }),
      };
    }),
  });
}

export async function materialFields(
  db: Parameters<typeof validateSkillSelection>[0],
  data: Record<string, unknown>,
) {
  const selectedSkills = normalizeSkillList(data.skills);
  const skills = selectedSkills.includes(ALL_SKILLS)
    ? [ALL_SKILLS]
    : await validateSkillSelection(db, selectedSkills);
  if (!skills.length) throw new BadRequestException('请至少关联一项技能');
  if (data.kind !== 'main' && data.kind !== 'aux')
    throw new BadRequestException('请选择主材或辅材');
  if (data.status !== 'enabled' && data.status !== 'disabled') {
    throw new BadRequestException('请选择材料状态');
  }
  for (const field of ['name', 'unit']) required(data[field], field);
  const images = data.images ?? [];
  if (
    !Array.isArray(images) ||
    images.length > 3 ||
    images.some(
      (url) =>
        typeof url !== 'string' || !/^\/uploads\/services\/[a-f0-9]+\.(png|jpg|webp)$/.test(url),
    )
  ) {
    throw new BadRequestException('每种材料最多上传 3 张图片');
  }
  if (data.purchasePrice == null || data.salePrice == null) {
    throw new BadRequestException('请填写采购价和对外售价');
  }
  const purchasePrice = money(data.purchasePrice);
  const salePrice = money(data.salePrice);
  const category = await resolveMaterialCategory(db, data);
  return {
    ...data,
    ...category,
    skills,
    images,
    purchasePrice,
    salePrice,
  };
}

export async function materialsForOrder(db: Prisma.TransactionClient, order: Order) {
  const configuredSkills = await orderServiceSkills(db, order);
  const skills = configuredSkills.length ? configuredSkills : CATEGORY_SKILLS[order.category];
  return activeMaterialCatalog(db, skills ?? []);
}

export async function activeMaterialCatalog(db: Prisma.TransactionClient, skills?: string[]) {
  await initializeMaterialCatalog(db);
  const required = new Set(skills?.map((skill) => skill.trim().toLowerCase()));
  const rows = await db.managementRecord.findMany({
    where: { module: MATERIAL_MODULE },
    orderBy: { id: 'asc' },
  });
  const categoryRows = await db.managementRecord.findMany({ where: { module: MATERIAL_CATEGORY_MODULE } });
  const categories = new Map(categoryRows.map((row) => [row.id, document(row.data)]));
  return rows
    .map<Document & { id: string }>((row) => {
      const {
        purchasePrice: _purchasePrice,
        salePrice,
        ...material
      } = document(row.data);
      const category = categories.get(String(material.categoryId ?? ''));
      return {
        ...material,
        category: category?.name ?? material.category,
        categoryText: localizedRecordField(category ?? {}, 'name', String(material.category ?? '')),
        nameText: localizedRecordField(material, 'name'),
        modelText: localizedRecordField(material, 'model'),
        id: row.id,
        unitPrice: money(salePrice ?? 0),
      };
    })
    .filter(
      (row) =>
        row.status === 'enabled' &&
        (!skills || normalizeSkillList(row.skills).some(
          (skill) => skill === ALL_SKILLS || required.has(skill.toLowerCase()),
        )),
    );
}

export async function selectedMaterialLines(
  db: Prisma.TransactionClient,
  order: Order,
  value: unknown,
) {
  const picks = records(value);
  if (
    !Array.isArray(value) ||
    !picks.length ||
    picks.length !== value.length ||
    picks.length > MAX_LINES
  ) {
    throw new BadRequestException('请选择 1 至 30 种材料');
  }
  const eligible = new Map((await materialsForOrder(db, order)).map((row) => [row.id, row]));
  const selected = new Set<string>();
  return picks.map(({ id, quantity }) => {
    if (
      typeof id !== 'string' ||
      !Number.isInteger(quantity) ||
      Number(quantity) < 1 ||
      Number(quantity) > MAX_QUANTITY ||
      selected.has(id)
    ) {
      throw new BadRequestException('材料不可重复，数量须为 1 至 999 的整数');
    }
    const material = eligible.get(id);
    if (!material) throw new BadRequestException('材料已停用或与订单所需技能不匹配，请重新选择');
    selected.add(id);
    return { ...material, quantity };
  });
}

export async function priceSelectedMaterials(db: Prisma.TransactionClient, selection: unknown) {
  const items = records(document(selection).items);
  const unpricedIds = items.filter((item) => item.unitPrice == null).map((item) => String(item.id));
  const rows = unpricedIds.length ? await db.managementRecord.findMany({
    where: { module: MATERIAL_MODULE, id: { in: unpricedIds } },
  }) : [];
  const prices = new Map(rows.map((row) => [row.id, money(document(row.data).salePrice ?? 0)]));
  return items.map((item) => ({
    ...item,
    unitPrice: money(item.unitPrice ?? prices.get(String(item.id)) ?? 0),
  }));
}
