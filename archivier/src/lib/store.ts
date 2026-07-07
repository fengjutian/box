import { create } from 'zustand';
import type { Toast } from '../types';

interface AppState {
  // 筛选
  filterType: string | null;
  setFilterType: (t: string | null) => void;

  // Toast 通知
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;

  // 侧栏
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

let toastId = 0;

export const useAppStore = create<AppState>((set) => ({
  filterType: null,
  setFilterType: (t) => set({ filterType: t }),

  toasts: [],
  addToast: (toast) => {
    const id = String(++toastId);
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    if (toast.level !== 'error') {
      const timeout = toast.level === 'warning' ? 8000 : 3000;
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, timeout);
    }
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
}));
