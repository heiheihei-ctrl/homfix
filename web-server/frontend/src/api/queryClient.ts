import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './request';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchInterval: 15_000,
      // 鉴权/权限类错误不重试，其余最多重试 1 次
      retry: (failureCount, error) => {
        if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status)) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});
