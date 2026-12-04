import { BadRequestException } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';

export const SKILL_DICTIONARY_MODULE = 'skill-dictionary';
export const SKILL_DICTIONARY_ID = 'homfix-skill-dictionary';
const defaultSkills = ['空调', '水电', '电工', '保洁', '木工', '家电', '锁具', '油漆', '泥水', '搬家', '空间设计', '软装设计'];

/** 把字符串 / 数组 / 逗号分隔文本统一成去重后的技能列表 */
export function normalizeSkillList(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [];
  return [
    ...new Set(
      raw
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

/** 服务项目 mobileData.skills 中配置的技能要求 */
export function serviceSkills(mobileData: unknown): string[] {
  if (!mobileData || typeof mobileData !== 'object' || Array.isArray(mobileData)) return [];
  return normalizeSkillList((mobileData as Record<string, unknown>).skills);
}

export async function loadSkillDictionary(prisma: PrismaClient): Promise<string[]> {
  const record = await prisma.managementRecord.findUnique({ where: { id: SKILL_DICTIONARY_ID } });
  return record ? serviceSkills(record.data) : defaultSkills;
}

export async function validateSkillSelection(
  prisma: PrismaClient,
  value: string[],
  existing: string[] = [],
): Promise<string[]> {
  const options = new Map([...existing, ...await loadSkillDictionary(prisma)]
    .map((skill) => [skill.toLowerCase(), skill]));
  return [...new Set(normalizeSkillList(value).map((skill) => {
    const canonical = options.get(skill.toLowerCase());
    if (!canonical) throw new BadRequestException(`技能「${skill}」未在技能字典中配置`);
    return canonical;
  }))];
}

/**
 * 派单技能校验：接单者须具备服务配置的全部技能。
 */
export function skillMatched(
  ownedSkills: string[],
  requiredSkills: string[],
): boolean {
  if (requiredSkills.length === 0) return true;
  const owned = new Set(ownedSkills.map((skill) => skill.trim().toLowerCase()));
  return requiredSkills.every((skill) => owned.has(skill.trim().toLowerCase()));
}
