import { api } from '@/lib/api/client';
import type {
  AppNotification,
  Contract,
  Coupon,
  FootprintGroup,
  House,
  HouseAddressSuggestion,
  PageResult,
  Service,
  User,
  VisitReminderList,
} from '@/types';

export const userApi = {
  async profile() {
    const { data } = await api.get<User>('/profile');
    return data;
  },

  async updateProfile(
    input: Partial<Pick<User, 'name' | 'phone' | 'email' | 'centerId' | 'avatar' | 'gender'>>,
  ) {
    const { data } = await api.patch<User>('/profile', input);
    return data;
  },

  async houses() {
    const { data } = await api.get<PageResult<House>>('/houses');
    return data;
  },

  async houseAddressSuggestions(city: string, keywords: string, signal?: AbortSignal) {
    const { data } = await api.get<HouseAddressSuggestion[]>('/houses/suggestions', {
      params: { city, keywords },
      signal,
    });
    return data;
  },

  async createHouse(input: Omit<House, 'id'>) {
    const { data } = await api.post<House>('/houses', input);
    return data;
  },

  async updateHouse(id: string, input: Partial<House>) {
    const { data } = await api.patch<House>(`/houses/${id}`, input);
    return data;
  },

  async deleteHouse(id: string) {
    const { data } = await api.delete<{ success: boolean }>(`/houses/${id}`);
    return data;
  },

  async setDefaultHouse(id: string) {
    const { data } = await api.patch<House[]>(`/houses/${id}/default`);
    return data;
  },

  async favorites() {
    const { data } = await api.get<PageResult<Service>>('/favorites');
    return data;
  },

  async toggleFavorite(serviceId: string) {
    const { data } = await api.post<{ favorited: boolean }>(`/favorites/${serviceId}/toggle`);
    return data;
  },

  async footprints() {
    const { data } = await api.get<FootprintGroup[]>('/footprints');
    return data;
  },

  async coupons(status?: Coupon['status']) {
    const { data } = await api.get<PageResult<Coupon>>('/coupons', {
      params: status ? { status } : undefined,
    });
    return data;
  },

  async claimCoupon(couponId: string) {
    const { data } = await api.post<Coupon>(`/coupons/${couponId}/claim`);
    return data;
  },

  async contracts() {
    const { data } = await api.get<PageResult<Contract>>('/contracts');
    return data;
  },

  async contract(id: string) {
    const { data } = await api.get<Contract>(`/contracts/${id}`);
    return data;
  },

  async notifications() {
    const { data } = await api.get<PageResult<AppNotification>>('/notifications');
    return data;
  },

  async unreadNotificationCount() {
    const { data } = await api.get<{ count: number }>('/notifications/unread-count');
    if (!Number.isInteger(data?.count) || data.count < 0) {
      throw new Error('Invalid unread notification count.');
    }
    return data.count;
  },

  async markAllNotificationsRead() {
    const { data } = await api.post<{ success: boolean }>('/notifications/read-all');
    return data;
  },

  async pendingReminders() { const { data } = await api.get<VisitReminderList>('/reminders/pending'); return data; },
  async acknowledgeReminder(id: string) { const { data } = await api.post<{ success: boolean; notificationId: string }>(`/reminders/${id}/acknowledge`); return data; },
  async markNotificationRead(id: string) {
    const { data } = await api.post<{ success: boolean }>(`/notifications/${id}/read`);
    return data;
  },
};
