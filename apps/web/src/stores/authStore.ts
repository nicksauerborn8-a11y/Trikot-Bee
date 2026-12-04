import { create } from 'zustand';
import type { UserDTO } from '@trikot-bee/shared';

interface AuthState {
  user: UserDTO | null;
  authModalOpen: boolean;
  setUser: (user: UserDTO | null) => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  authModalOpen: false,
  setUser: (user) => set({ user }),
  openAuthModal: () => set({ authModalOpen: true }),
  closeAuthModal: () => set({ authModalOpen: false }),
}));
