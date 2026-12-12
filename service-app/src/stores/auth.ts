import { isAxiosError } from 'axios';
import { create } from 'zustand';

import { workerApi } from '@/lib/api/worker';
import { unregisterAndroidPush } from '@/lib/device/android-push';
import { queryClient } from '@/lib/query/client';
import {
  clearSessionTokens,
  getAccessToken,
  setAccessToken,
  setRefreshToken,
} from '@/lib/storage/secure-store';
import type { WorkerProfile, WorkerSession } from '@/types';

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  worker: WorkerProfile | null;
  token: string | null;
  hydrate: () => Promise<void>;
  signIn: (input: { phone: string; code: string }) => Promise<WorkerSession>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  patchWorker: (patch: Partial<WorkerProfile>) => void;
}

let hydrating = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'idle',
  worker: null,
  token: null,

  hydrate: async () => {
    if (hydrating || get().status === 'authenticated') return;
    hydrating = true;
    set({ status: 'loading' });

    try {
      const token = await getAccessToken();
      if (!token) {
        set({ status: 'unauthenticated', token: null, worker: null });
        return;
      }
      const session = await workerApi.session();
      set({ status: 'authenticated', token, worker: session.worker });
    } catch (error) {
      const unauthorized = isAxiosError(error) && error.response?.status === 401;
      if (unauthorized) {
        await clearSessionTokens();
        set({ status: 'unauthenticated', token: null, worker: null });
        return;
      }
      const token = await getAccessToken();
      set({ status: token ? 'authenticated' : 'unauthenticated', token, worker: get().worker });
    } finally {
      hydrating = false;
    }
  },

  signIn: async (input) => {
    set({ status: 'loading' });
    try {
      const session = await workerApi.login(input);
      await Promise.all([
        setAccessToken(session.accessToken),
        setRefreshToken(session.refreshToken),
      ]);
      set({
        status: 'authenticated',
        token: session.accessToken,
        worker: session.worker,
      });
      return session;
    } catch (error) {
      set({ status: 'unauthenticated', token: null, worker: null });
      throw error;
    }
  },

  signOut: async () => {
    await unregisterAndroidPush();
    await clearSessionTokens();
    queryClient.clear();
    set({ status: 'unauthenticated', token: null, worker: null });
  },

  refreshSession: async () => {
    try {
      const session = await workerApi.session();
      set({ worker: session.worker, status: 'authenticated' });
    } catch {
      // Keep the cached worker while offline.
    }
  },

  patchWorker: (patch) =>
    set((state) => ({
      worker: state.worker ? { ...state.worker, ...patch } : state.worker,
    })),
}));
