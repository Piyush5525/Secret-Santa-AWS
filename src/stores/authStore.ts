import { create } from 'zustand';

interface AuthState {
  email: string | null;
  token: string | null;
  setAuth: (email: string, token: string) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  email: localStorage.getItem('sss.email'),
  token: localStorage.getItem('sss.token'),
  setAuth: (email, token) => {
    localStorage.setItem('sss.email', email);
    localStorage.setItem('sss.token', token);
    set({ email, token });
  },
  clearAuth: () => {
    localStorage.removeItem('sss.email');
    localStorage.removeItem('sss.token');
    set({ email: null, token: null });
  },
}));
