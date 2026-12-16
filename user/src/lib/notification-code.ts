import type { AppNotification } from '../types';

export function notificationCode(item: Pick<AppNotification, 'code' | 'title' | 'params'>) {
  if (item.code && item.code !== 'construction_completed') return item.code;
  // Older records used the same code for both stages and copied Chinese into every locale.
  const title = typeof item.title === 'string' ? item.title : item.title?.zh;
  if (item.params?.stage === 'rectification' || (!item.params?.stage && title === '整改已完成，待重新验收')) {
    return 'rectification_completed';
  }
  return title === '施工已完成，待验收' ? 'construction_completed' : item.code;
}
