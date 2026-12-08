import { language } from '@/i18n';

const TAG_COLORS = [
  'cyan',
  'blue',
  'gold',
  'green',
  'purple',
  'magenta',
  'orange',
  'geekblue',
  'lime',
  'volcano',
  'red',
] as const;

/** 按分类标识稳定取色，分类调整顺序时颜色不会跟着变 */
export function categoryTagColor(id: string): string {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % 100000;
  }
  return TAG_COLORS[hash % TAG_COLORS.length];
}

export function categoryLabel(name: Record<string, string> | undefined, id: string): string {
  return name?.[language] || name?.zh || name?.en || name?.ms || id;
}

export function materialCategoryLabel(category: Record<string, unknown>): string {
  return categoryLabel({
    zh: typeof category.name === 'string' ? category.name : '',
    en: typeof category.nameEn === 'string' ? category.nameEn : '',
    ms: typeof category.nameMs === 'string' ? category.nameMs : '',
  }, '');
}
