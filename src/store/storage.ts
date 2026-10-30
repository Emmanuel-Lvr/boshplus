import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

/** Used while Expo renders the web build on the server (no `window`, nothing to persist to). */
export const serverStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

/** AsyncStorage on the device; a no-op during server-side rendering, where AsyncStorage's web build would crash. */
export const appStorage: StateStorage = typeof window === 'undefined' ? serverStorage : AsyncStorage;
