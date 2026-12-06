import { create } from 'zustand';
import type { CallDTO, PublicUser } from '@connectly/shared';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'info' | 'success' | 'warning' | 'error';
}

export interface IncomingCallState {
  call: CallDTO;
  caller: PublicUser;
}

type ThemeMode = 'dark' | 'light';

const typingClearTimers = new Map<string, number>();

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem('connectly_theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return 'light';
}

function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

interface CallStoreState {
  theme: ThemeMode;
  incomingCall: IncomingCallState | null;
  outgoingCall: CallDTO | null;
  toasts: ToastItem[];
  socketConnected: boolean;
  typingByUserId: Record<string, boolean>;
  setTheme: (theme: ThemeMode) => void;
  setIncomingCall: (incoming: IncomingCallState | null) => void;
  setOutgoingCall: (call: CallDTO | null) => void;
  setSocketConnected: (connected: boolean) => void;
  setUserTyping: (userId: string, isTyping: boolean) => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
  clearCallOverlays: () => void;
}

const initialTheme = getInitialTheme();
applyThemeClass(initialTheme);

export const useCallStore = create<CallStoreState>((set) => ({
  theme: initialTheme,
  incomingCall: null,
  outgoingCall: null,
  toasts: [],
  socketConnected: false,
  typingByUserId: {},
  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('connectly_theme', theme);
    }
    applyThemeClass(theme);
    set({ theme });
  },
  setIncomingCall: (incomingCall) => set({ incomingCall }),
  setOutgoingCall: (outgoingCall) => set({ outgoingCall }),
  setSocketConnected: (socketConnected) => set({ socketConnected }),
  setUserTyping: (userId, isTyping) => {
    const existing = typingClearTimers.get(userId);
    if (existing !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(existing);
      typingClearTimers.delete(userId);
    }

    set((state) => ({
      typingByUserId: {
        ...state.typingByUserId,
        [userId]: isTyping,
      },
    }));

    if (isTyping && typeof window !== 'undefined') {
      const timer = window.setTimeout(() => {
        typingClearTimers.delete(userId);
        set((state) => ({
          typingByUserId: {
            ...state.typingByUserId,
            [userId]: false,
          },
        }));
      }, 4000);
      typingClearTimers.set(userId, timer);
    }
  },
  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    set((state) => ({ toasts: [...state.toasts.slice(-4), { ...toast, id }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, 5000);
    }
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  clearCallOverlays: () => set({ incomingCall: null, outgoingCall: null }),
}));
