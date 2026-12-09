import { Platform } from 'react-native';

import { api } from '@/lib/api/client';
import type { CreateOrderInput, Order, OrderFilter, PageResult } from '@/types';

function normalizePendingOrder(order: Order): Order {
  return order.status === 'PENDING' && order.state === 'repair_dispatched'
    ? { ...order, state: 'repair_pending' }
    : order;
}

export type OrderAction =
  | 'confirm_design'
  | 'approve_quote'
  | 'sign_contract'
  | 'decline_repair'
  | 'confirm_material'
  | 'confirm_selected_materials'
  | 'approve_addition'
  | 'reject_addition'
  | 'accept_work'
  | 'reject_work'
  | 'request_after_sale'
  | 'cancel_after_sale'
  | 'cancel'
  | 'reschedule';

export const orderApi = {
  async list(filter: OrderFilter = 'all') {
    const { data } = await api.get<PageResult<Order>>('/orders', { params: { filter } });
    return { ...data, items: data.items.map(normalizePendingOrder) };
  },

  async detail(id: string) {
    const { data } = await api.get<Order>(`/orders/${id}`);
    return normalizePendingOrder(data);
  },

  async create(input: CreateOrderInput) {
    const { data } = await api.post<Order>('/orders', input);
    return normalizePendingOrder(data);
  },

  async action(id: string, action: OrderAction, payload?: Record<string, unknown>) {
    const { data } = await api.post<Order>(`/orders/${id}/actions`, { action, payload });
    return normalizePendingOrder(data);
  },

  async checkout(id: string) {
    const { data } = await api.post<Order | { checkoutUrl: string; returnUrl?: string }>(
      `/orders/${id}/actions`,
      { action: 'pay', payload: { returnToApp: Platform.OS === 'ios' || Platform.OS === 'android' } },
    );
    return 'checkoutUrl' in data ? data : { order: normalizePendingOrder(data) };
  },

  async review(id: string, rating: number, review?: string, photos?: string[]) {
    const { data } = await api.post<Order>(`/orders/${id}/review`, { rating, review, photos });
    return data;
  },
};
