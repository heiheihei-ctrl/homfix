import AsyncStorage from '@react-native-async-storage/async-storage';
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

type AuthStatus = 'idle' | 'loading' | 'offline' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  offlineRole: WorkerProfile['role'] | null;
  worker: WorkerProfile | null;
  token: string | null;
  hydrate: () => Promise<void>;
  signIn: (input: { phone: string; code: string }) => Promise<WorkerSession>;
  signOut: (expired?: boolean) => Promise<void>;
  refreshSession: () => Promise<void>;
  patchWorker: (patch: Partial<WorkerProfile>) => void;
}

// Keep only the role for the offline screen. Never cache profile or financial data.
const snapshotKey = 'homfixpro.workerRole';
const saveRole = (worker: WorkerProfile) =>
  AsyncStorage.setItem(snapshotKey, worker.role).catch(() => undefined);
let hydrating = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'idle',
  offlineRole: null,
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
      if (get().status !== 'loading') return;
      await saveRole(session.worker);
      set({ status: 'authenticated', token, worker: session.worker, offlineRole: null });
    } catch (error) {
      if (get().status !== 'loading') return;
      if (isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
        await get().signOut(true);
        return;
      }
      const role = await AsyncStorage.getItem(snapshotKey).catch(() => null);
      set({
        status: 'offline',
        offlineRole: role === 'tech' || role === 'designer' || role === 'manager' ? role : null,
        token: null,
        worker: null,
      });
    } finally {
      hydrating = false;
    }
  },

  signIn: async (input) => {
    try {
      const session = await workerApi.login(input);
      await Promise.all([
        setAccessToken(session.accessToken),
        setRefreshToken(session.refreshToken),
        saveRole(session.worker),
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

  signOut: async (expired = false) => {
    // A 401 can originate in push registration itself. Don't await that request here.
    if (expired) void unregisterAndroidPush();
    else await unregisterAndroidPush();
    try {
      await Promise.all([clearSessionTokens(), AsyncStorage.removeItem(snapshotKey)]);
    } finally {
      queryClient.clear();
      set({ status: 'unauthenticated', token: null, worker: null, offlineRole: null });
    }
  },

  refreshSession: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const session = await workerApi.session();
      if (get().token !== token) return;
      set({ worker: session.worker, status: 'authenticated' });
      await saveRole(session.worker);
    } catch {
      // Keep the cached worker while offline.
    }
  },

  patchWorker: (patch) =>
    set((state) => ({
      worker: state.worker ? { ...state.worker, ...patch } : state.worker,
    })),
}));
