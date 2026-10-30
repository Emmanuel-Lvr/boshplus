import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { serverStorage } from './storage';

/** Keychain / Keystore backed storage so the mock session survives reloads. */
const deviceStorage: StateStorage = {
  getItem: (name) => SecureStore.getItemAsync(name),
  setItem: (name, value) => SecureStore.setItemAsync(name, value),
  removeItem: (name) => SecureStore.deleteItemAsync(name),
};

/** SecureStore has no server-side (or web) implementation, so server rendering gets the no-op storage. */
const secureStorage: StateStorage = typeof window === 'undefined' ? serverStorage : deviceStorage;

interface SessionState {
  /** True once onboarding + sign-up has been completed. Placeholder until Clerk is wired. */
  signedIn: boolean;
  hydrated: boolean;
  /** Set when the student chose "Sign in again": the intro opens Log In straight away. Not saved. */
  logInNext: boolean;
  signIn: () => void;
  signOut: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      signedIn: false,
      hydrated: false,
      logInNext: false,
      signIn: () => set({ signedIn: true }),
      signOut: () => set({ signedIn: false }),
    }),
    {
      name: 'boshplus-session',
      storage: createJSONStorage(() => secureStorage),
      partialize: (s) => ({ signedIn: s.signedIn }),
      onRehydrateStorage: () => () => useSessionStore.setState({ hydrated: true }),
    },
  ),
);
