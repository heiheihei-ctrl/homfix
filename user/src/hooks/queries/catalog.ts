import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { catalogApi } from '@/lib/api/catalog';
import { userApi } from '@/lib/api/user';

import { queryKeys } from './keys';

export function useHome() {
  return useQuery({ queryKey: queryKeys.home, queryFn: catalogApi.home });
}

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories, queryFn: catalogApi.categories });
}

export function useCenters() {
  return useQuery({ queryKey: queryKeys.centers, queryFn: catalogApi.centers });
}

export function useServices(params?: { categoryId?: string; q?: string }) {
  return useQuery({
    queryKey: queryKeys.services(params),
    queryFn: () => catalogApi.services(params),
  });
}

export function useService(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.service(id ?? ''),
    queryFn: () => catalogApi.service(id as string),
    enabled: Boolean(id),
  });
}

export function useServiceReviews(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.serviceReviews(id ?? ''),
    queryFn: () => catalogApi.reviews(id as string),
    enabled: Boolean(id),
  });
}

export function useCaseStudies() {
  return useQuery({ queryKey: queryKeys.cases, queryFn: catalogApi.cases });
}

export function useCaseStudy(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.caseStudy(id ?? ''),
    queryFn: () => catalogApi.caseStudy(id as string),
    enabled: Boolean(id),
  });
}

export function useFavorites() {
  return useQuery({ queryKey: queryKeys.favorites, queryFn: userApi.favorites });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (serviceId: string) => userApi.toggleFavorite(serviceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.home });
    },
  });
}

export function useFootprints() {
  return useQuery({ queryKey: queryKeys.footprints, queryFn: userApi.footprints });
}
