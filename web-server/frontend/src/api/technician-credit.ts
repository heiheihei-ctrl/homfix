import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { request } from './request';

export interface CreditRule {
  event: string;
  name: string;
  points: number;
  dailyLimit: number;
  enabled: boolean;
  note: string;
}

export interface CreditSettings {
  initial: number;
  maximum: number;
  threshold: number;
  rules: CreditRule[];
}

interface CreditConfiguration extends CreditSettings {
  events: Record<string, string>;
}

export interface CreditEntry {
  id: string;
  at: string;
  name: string;
  event: string;
  delta: number;
  before: number;
  after: number;
  orderNo?: string;
  reason?: string;
  actor: string;
}

export interface CreditLedger extends Omit<CreditSettings, 'rules'> {
  score: number;
  added: number;
  deducted: number;
  entries: CreditEntry[];
}

const settingsKey = ['technician-credit-rules'];
const ledgerKey = (id: number) => ['technician-credit', id];

export function useCreditSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: () => request<CreditConfiguration>({ url: '/technicians/credit-rules' }),
  });
}

export function useSaveCreditSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: CreditSettings) => request<CreditConfiguration>({
      url: '/technicians/credit-rules', method: 'PATCH', data,
    }),
    onSuccess: (value) => {
      client.setQueryData(settingsKey, value);
      void client.invalidateQueries({ queryKey: ['technician-credit'] });
    },
  });
}

export function useCreditLedger(id: number) {
  return useQuery({
    queryKey: ledgerKey(id),
    queryFn: () => request<CreditLedger>({ url: `/technicians/${id}/credit` }),
  });
}

export function useAdjustCredit(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: { points: number; reason: string; orderNo?: string }) =>
      request<CreditLedger>({ url: `/technicians/${id}/credit`, method: 'POST', data }),
    onSuccess: (value) => {
      client.setQueryData(ledgerKey(id), value);
      void client.invalidateQueries({ queryKey: ['technicians'] });
    },
  });
}
