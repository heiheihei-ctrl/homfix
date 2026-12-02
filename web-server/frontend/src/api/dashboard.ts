import { useQuery } from '@tanstack/react-query';
import { request } from './request';

export interface DashboardStats {
  totalLeads: number;
  newLeads: number;
  totalContractAmount: number;
  todayReceived: number;
  leadsGrowth: number;
  contractGrowth: number;
  receivedGrowth: number;
  statDate: string;
  updatedAt: string;
}

export interface RegionDistribution {
  city: string;
  /** 城市规范名（与订单 city 字段一致），用于筛选订单 */
  cityName: string;
  cityCn: string;
  /** 所属州（与地图 GeoJSON name 对应） */
  state: string;
  /** [lng, lat] */
  coord: [number, number];
  leads: number;
  orders: number;
  amount: number;
  ratio: number;
}

export interface DashboardTrend {
  date: string;
  leads: number;
  received: number;
}

export interface DashboardTodo {
  pendingOrders: number;
  processingOrders: number;
  pendingAudits: number;
  pendingPayments: number;
  recentOrders: Array<{
    id: number;
    orderNo: string;
    customerName: string;
    serviceName: string;
    city: string;
    amount: number;
    status: string;
    createdAt: string;
  }>;
}

export const dashboardKeys = {
  stats: ['dashboard', 'stats'] as const,
  regions: ['dashboard', 'regions'] as const,
  trend: ['dashboard', 'trend'] as const,
  todo: ['dashboard', 'todo'] as const,
};

export function useDashboardStats() {
  return useQuery({
    queryKey: dashboardKeys.stats,
    queryFn: () => request<DashboardStats>({ url: '/dashboard/stats' }),
    refetchInterval: 60_000, // 每分钟刷新一次流水
  });
}

export function useRegionDistribution(enabled = true) {
  return useQuery({
    queryKey: dashboardKeys.regions,
    queryFn: () => request<RegionDistribution[]>({ url: '/dashboard/regions' }),
    enabled,
  });
}

export function useDashboardTrend() {
  return useQuery({
    queryKey: dashboardKeys.trend,
    queryFn: () => request<DashboardTrend[]>({ url: '/dashboard/trend' }),
  });
}

export function useDashboardTodo() {
  return useQuery({
    queryKey: dashboardKeys.todo,
    queryFn: () => request<DashboardTodo>({ url: '/dashboard/todo' }),
  });
}
