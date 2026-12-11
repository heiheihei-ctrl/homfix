import { api } from '@/lib/api/client';
import type {
  CaseStudy,
  Category,
  HomeData,
  LocalizedText,
  PageResult,
  Service,
  ServiceCenter,
} from '@/types';

export interface ServiceReview {
  tags?: string[];
  id: string;
  author: string;
  rating: number;
  date: string;
  comment: LocalizedText;
  serviceId: string;
  photos?: string[];
}

export const catalogApi = {
  async home() {
    const { data } = await api.get<HomeData>('/home');
    return data;
  },

  async categories() {
    const { data } = await api.get<Category[]>('/categories');
    return data;
  },

  async centers() {
    const { data } = await api.get<ServiceCenter[]>('/centers');
    return data;
  },

  async center(id: string) {
    const { data } = await api.get<ServiceCenter>(`/centers/${id}`);
    return data;
  },

  async services(params?: { categoryId?: string; q?: string }) {
    const { data } = await api.get<PageResult<Service>>('/services', { params });
    return data;
  },

  async service(id: string) {
    const { data } = await api.get<Service>(`/services/${id}`);
    return data;
  },

  async reviews(serviceId: string) {
    const { data } = await api.get<ServiceReview[]>(`/services/${serviceId}/reviews`);
    return data;
  },

  async cases() {
    const { data } = await api.get<CaseStudy[]>('/cases');
    return data;
  },

  async caseStudy(id: string) {
    const { data } = await api.get<CaseStudy>(`/cases/${id}`);
    return data;
  },
};
