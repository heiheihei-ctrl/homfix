import { Platform } from 'react-native';

import { api } from '@/lib/api/client';
import type { CreateOrderInput, Order, OrderFilter, OrderReviewInput, PageResult } from '@/types';

function normalizeOrder(order: Order): Order {
  if (order.status === 'CANCELLED') {
    const refund = order.refundRequest;
    const refundInProgress =
      refund?.status === 'pending' || (refund?.status === 'approved' && refund.amount > 0);
    const state = order.state !== 'cancelled' && refundInProgress ? 'refund_pending' : 'cancelled';
    return order.state === state ? order : { ...order, state };
  }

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
  | 'schedule_after_sale'
  | 'cancel_after_sale'
  | 'resolve_after_sale'
  | 'cancel'
  | 'reschedule';

export const orderApi = {
  async list(filter: OrderFilter = 'all') {
    const { data } = await api.get<PageResult<Order>>('/orders', { params: { filter } });
    return { ...data, items: data.items.map(normalizeOrder) };
  },

  async detail(id: string) {
    const { data } = await api.get<Order>(`/orders/${id}`);
    return normalizeOrder(data);
  },

  async create(input: CreateOrderInput | { type: 'membership_card_purchase'; cardId: number }) {
    const { data } = await api.post<Order>('/orders', input);
    return normalizeOrder(data);
  },

  async action(id: string, action: OrderAction, payload?: Record<string, unknown>) {
    const { data } = await api.post<Order>(`/orders/${id}/actions`, { action, payload });
    return normalizeOrder(data);
  },

  async checkout(id: string) {
    const { data } = await api.post<Order | { checkoutUrl: string; returnUrl?: string }>(
      `/orders/${id}/actions`,
      { action: 'pay', payload: { returnToApp: Platform.OS === 'ios' || Platform.OS === 'android' } },
    );
    return 'checkoutUrl' in data ? data : { order: normalizeOrder(data) };
  },

  async review(id: string, input: OrderReviewInput) {
    const { data } = await api.post<Order>(`/orders/${id}/review`, input);
    return data;
  },
};
