/** 「分类管理」里的分类在表格/标签中的展示辅助 */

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

/** 分类名称：优先中文，其次英文/马来文，最后退回标识 */
export function categoryLabel(name: Record<string, string> | undefined, id: string): string {
  return name?.zh || name?.en || name?.ms || id;
}
