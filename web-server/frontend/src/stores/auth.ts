import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Role = 'admin' | 'manager' | 'finance' | 'staff' | 'branch';

export interface UserInfo {
  id: number;
  username: string;
  role: Role;
  /** 业务中心账号：归属中心 */
  businessCenterId?: number | null;
  businessCenterName?: string | null;
  /** 业务中心覆盖城市 */
  city?: string | null;
}

interface AuthState {
  token: string | null;
  user: UserInfo | null;
  setAuth: (token: string, user: UserInfo) => void;
  setUser: (user: UserInfo) => void;
  logout: () => void;
}

/** 登录态：持久化到 localStorage，刷新页面不丢失 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
    }),
    {
      name: 'homfix-auth',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
