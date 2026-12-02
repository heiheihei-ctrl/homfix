import { WorkerRole } from '@prisma/client';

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

/**
 * 派单技能校验：技师必须至少命中一项服务所需技能；
 * 设计师不区分技能，任何服务都可以派。
 */
export function skillMatched(
  role: WorkerRole | string | null | undefined,
  ownedSkills: string[],
  requiredSkills: string[],
): boolean {
  if (role === WorkerRole.DESIGNER || role === 'DESIGNER') return true;
  if (requiredSkills.length === 0) return true;
  const owned = new Set(ownedSkills.map((skill) => skill.trim().toLowerCase()));
  return requiredSkills.some((skill) => owned.has(skill.trim().toLowerCase()));
}
