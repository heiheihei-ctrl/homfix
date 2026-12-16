import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { orderApi, type OrderAction } from '@/lib/api/orders';
import type { CreateOrderInput, Order, OrderFilter, OrderReviewInput } from '@/types';

import { queryKeys } from './keys';

export function useOrders(filter: OrderFilter = 'all', enabled = true) {
  return useQuery({
    enabled,
    queryKey: queryKeys.orders(filter),
    queryFn: () => orderApi.list(filter),
    refetchInterval: filter === 'after_sale' ? 15000 : false,
  });
}

export function useOrder(id: string | undefined, watchPayment = false) {
  return useQuery({
    queryKey: queryKeys.order(id ?? ''),
    queryFn: () => orderApi.detail(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      (watchPayment && query.state.data?.status !== 'CANCELLED' &&
        query.state.data?.payments.some((payment) => payment.status === 'pending')) ||
      query.state.data?.cancellationFeePending === true ||
      query.state.data?.unableReview?.status === 'pending' ||
      (query.state.data?.state === 'repair_quote' && Boolean(query.state.data.quoteConfirmBy)) ||
      query.state.data?.refundRequest?.status === 'pending'
        ? 4000
        : query.state.data?.status === 'PROCESSING' ? 15000 : false,
  });
}

function useInvalidateOrders() {
  const queryClient = useQueryClient();
  return (order?: Order) => {
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.home });
    if (order) {
      queryClient.setQueryData(queryKeys.order(order.id), order);
    }
  };
}

export function useCreateOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: CreateOrderInput) => orderApi.create(input),
    onSuccess: (order) => invalidate(order),
  });
}

export function useOrderAction(id: string) {
  const invalidate = useInvalidateOrders();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { action: OrderAction; payload?: Record<string, unknown> }) =>
      orderApi.action(id, input.action, input.payload),
    onSuccess: (order, { action }) => {
      invalidate(order);
      if (action === 'approve_quote') void queryClient.invalidateQueries({ queryKey: ['coupons'] });
    },
  });
}

export function useOrderCheckout(id: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: () => orderApi.checkout(id),
    onSuccess: (result) => {
      if ('order' in result) invalidate(result.order);
    },
  });
}

export function useSubmitReview(id: string) {
  const invalidate = useInvalidateOrders();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: OrderReviewInput) => orderApi.review(id, input),
    onSuccess: (order) => {
      invalidate(order);
      void queryClient.invalidateQueries({ queryKey: queryKeys.serviceReviews(order.serviceId) });
    },
  });
}
