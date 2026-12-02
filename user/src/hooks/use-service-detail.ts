import { useRouter } from 'expo-router';

import { routes } from '@/lib/routes';

/**
 * 统一的服务详情入口。
 * 足迹、订单、案例等只有服务 id 的场景，直接打开服务详情页。
 */
export function useOpenServiceDetail() {
  const router = useRouter();

  return (serviceId: string) => {
    if (!serviceId) return;
    router.push(routes.service(serviceId));
  };
}
