import { isAxiosError } from 'axios';
import { create } from 'zustand';

import { authApi, type LoginInput, type RegisterInput } from '@/lib/api/auth';
import { unregisterAndroidPush } from '@/lib/device/android-push';
import { queryClient } from '@/lib/query/client';
import {
  clearSessionTokens,
  getAccessToken,
  setAccessToken,
  setRefreshToken,
} from '@/lib/storage/secure-store';
import type { AuthSession, User } from '@/types';

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  token: string | null;
  user: User | null;
  error: string | null;
  sessionExpired: boolean;
  hydrate: () => Promise<void>;
  signIn: (input: LoginInput) => Promise<AuthSession>;
  register: (input: RegisterInput) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateUser: (user: Partial<User>) => void;
}

let hydrating = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'idle',
  token: null,
  user: null,
  error: null,
  sessionExpired: false,

  hydrate: async () => {
    if (hydrating || get().status === 'authenticated') return;
    hydrating = true;
    set({ status: 'loading', error: null });

    try {
      const token = await getAccessToken();
      if (!token) {
        set({ status: 'unauthenticated', token: null, user: null });
        return;
      }

      const user = await authApi.profile();
      set({ status: 'authenticated', token, user });
    } catch (error) {
      const isAuthError = isAxiosError(error) && error.response?.status === 401;
      if (isAuthError) {
        await clearSessionTokens();
        set({ status: 'unauthenticated', token: null, user: null, sessionExpired: true });
      } else {
        // Network hiccup: keep the cached token so the user can retry from the app.
        const token = await getAccessToken();
        set({ status: token ? 'authenticated' : 'unauthenticated', token, user: get().user });
      }
    } finally {
      hydrating = false;
    }
  },

  signIn: async (input) => {
    set({ status: 'loading', error: null });
    try {
      const session = await authApi.login(input);
      await Promise.all([
        setAccessToken(session.accessToken),
        setRefreshToken(session.refreshToken),
      ]);
      set({
        status: 'authenticated',
        token: session.accessToken,
        user: session.user,
        error: null,
        sessionExpired: false,
      });
      return session;
    } catch (error) {
      set({ status: 'unauthenticated', token: null, user: null });
      throw error;
    }
  },

  register: async (input) => {
    set({ status: 'loading', error: null });
    try {
      const session = await authApi.register(input);
      await Promise.all([
        setAccessToken(session.accessToken),
        setRefreshToken(session.refreshToken),
      ]);
      set({
        status: 'authenticated',
        token: session.accessToken,
        user: session.user,
        error: null,
        sessionExpired: false,
      });
      return session;
    } catch (error) {
      set({ status: 'unauthenticated', token: null, user: null });
      throw error;
    }
  },

  signOut: async () => {
    await unregisterAndroidPush();
    await clearSessionTokens();
    queryClient.clear();
    set({ status: 'unauthenticated', token: null, user: null, error: null });
  },

  refreshProfile: async () => {
    try {
      const user = await authApi.profile();
      set({ user, status: 'authenticated' });
    } catch {
      // Keep the cached profile if the network is temporarily unavailable.
    }
  },

  updateUser: (patch) =>
    set((state) => ({
      user: state.user ? { ...state.user, ...patch } : state.user,
    })),
}));
