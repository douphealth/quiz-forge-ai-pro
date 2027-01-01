import { create } from "zustand";
import { api } from "@/lib/api";
import type { ApiUser } from "@/shared/api";

interface AuthState {
  user: ApiUser | null;
  /** True until the server has said for the first time who is signed in. */
  loading: boolean;

  // Actions
  refresh: () => Promise<void>;
  signUp: (input: { email: string; password: string; full_name: string }) => Promise<string | undefined>; // the recovery code
  signIn: (input: { email: string; password: string }) => Promise<void>;
  recover: (input: { email: string; code: string; new_password: string }) => Promise<string | undefined>; // a new recovery code
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  let asking: Promise<void> | null = null;

  const ask = async () => {
    const before = get().user;
    try {
      const { user } = await api.me();
      // Somebody who signed in or out in the meantime knows better than this answer.
      if (get().user === before) set({ user });
    } catch {
      /* without an answer nothing is known that would change who is signed in */
    }
    set({ loading: false });
  };

  return {
    user: null,
    loading: true,

    refresh: () => (asking ??= ask().finally(() => (asking = null))),

    signUp: async (input) => {
      const { user, recovery_code } = await api.signUp(input);
      set({ user, loading: false });
      return recovery_code;
    },
    signIn: async (input) => {
      const { user } = await api.signIn(input);
      set({ user, loading: false });
    },
    recover: async (input) => {
      const { user, recovery_code } = await api.recover(input);
      set({ user, loading: false });
      return recovery_code;
    },
    signOut: async () => {
      await api.signOut();
      set({ user: null });
    },
    deleteAccount: async (password) => {
      await api.deleteAccount(password);
      set({ user: null });
    },
  };
});
