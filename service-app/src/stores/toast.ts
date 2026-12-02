import { create } from 'zustand';

interface ToastState {
  message: string | null;
  visible: boolean;
  /** Bumped on every show so repeat messages still restart the timer. */
  seq: number;
  show: (message: string) => void;
  hide: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  message: null,
  visible: false,
  seq: 0,
  show: (message) => set((state) => ({ message, visible: true, seq: state.seq + 1 })),
  hide: () => set({ visible: false }),
}));

export function toast(message: string) {
  useToastStore.getState().show(message);
}
