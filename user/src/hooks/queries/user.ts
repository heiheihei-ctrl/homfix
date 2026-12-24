import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { userApi } from '@/lib/api/user';
import { useAuthStore } from '@/stores/auth';
import type { Coupon, House, PageResult } from '@/types';

import { queryKeys } from './keys';

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: userApi.profile });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: userApi.updateProfile,
    onSuccess: async (profile) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.profile });
      const session = useAuthStore.getState();
      if (session.status !== 'authenticated' || (session.user && session.user.id !== profile.id)) {
        return;
      }
      session.updateUser(profile);
      queryClient.setQueryData(queryKeys.profile, profile);
    },
  });
}

export function useContracts() {
  return useQuery({ queryKey: queryKeys.contracts, queryFn: userApi.contracts });
}

export function useContract(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.contract(id ?? ''),
    queryFn: () => userApi.contract(id as string),
    enabled: Boolean(id),
  });
}

export function useHouses() {
  return useQuery({ queryKey: queryKeys.houses, queryFn: userApi.houses });
}

function useRefreshHouses() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.houses });
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
  };
}

export function useCreateHouse() {
  const queryClient = useQueryClient();
  const refresh = useRefreshHouses();
  return useMutation({
    mutationFn: (input: Omit<House, 'id'>) => userApi.createHouse(input),
    onSuccess: async (house) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.houses });
      queryClient.setQueryData<PageResult<House>>(queryKeys.houses, (previous) => {
        const entries = (previous?.items ?? []).filter((item) => item.id !== house.id);
        const items = entries.map((item) =>
          house.isDefault ? { ...item, isDefault: false } : item,
        );
        return { items: [...items, house], total: items.length + 1 };
      });
      refresh();
    },
  });
}

export function useUpdateHouse() {
  const queryClient = useQueryClient();
  const refresh = useRefreshHouses();
  return useMutation({
    mutationFn: (input: { id: string; patch: Partial<House> }) =>
      userApi.updateHouse(input.id, input.patch),
    onSuccess: async (house) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.houses });
      queryClient.setQueryData<PageResult<House>>(queryKeys.houses, (current) =>
        current && { ...current, items: current.items.map((item) => item.id === house.id ? house : item) },
      );
      refresh();
    },
  });
}

export function useDeleteHouse() {
  const refresh = useRefreshHouses();
  return useMutation({
    mutationFn: (id: string) => userApi.deleteHouse(id),
    onSuccess: refresh,
  });
}

export function useSetDefaultHouse() {
  const refresh = useRefreshHouses();
  return useMutation({
    mutationFn: (id: string) => userApi.setDefaultHouse(id),
    onSuccess: refresh,
  });
}

export function useCoupons(status?: Coupon['status']) {
  return useQuery({
    queryKey: queryKeys.coupons(status),
    queryFn: () => userApi.coupons(status),
  });
}

export function useClaimCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (couponId: string) => userApi.claimCoupon(couponId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.coupons() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.home });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}

export function useNotifications() {
  return useQuery({ queryKey: queryKeys.notifications, queryFn: userApi.notifications });
}

export function useUnreadNotificationCount(enabled = true) {
  return useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: userApi.unreadNotificationCount,
    enabled,
    staleTime: 60_000,
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: userApi.markAllNotificationsRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => userApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

export function usePendingReminders(enabled: boolean) {
  const client = useQueryClient();
  const query = useQuery({
    enabled,
    queryKey: queryKeys.reminders,
    queryFn: userApi.pendingReminders,
    refetchInterval: enabled ? 30_000 : false,
  });
  useEffect(() => {
    if (!enabled || !query.dataUpdatedAt) return;
    // pendingFor may have just materialized a message-center notification.
    void client.invalidateQueries({ queryKey: queryKeys.notifications });
  }, [client, enabled, query.dataUpdatedAt]);
  return query;
}
export function useAcknowledgeReminder() { const client=useQueryClient(); return useMutation({ mutationFn:(id:string)=>userApi.acknowledgeReminder(id), onSuccess:()=>{ void client.invalidateQueries({queryKey:queryKeys.reminders}); void client.invalidateQueries({queryKey:queryKeys.notifications}); void client.invalidateQueries({queryKey:queryKeys.unreadCount}); } }); }