import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { useForumSignal } from '@/community/signal';
import { useSessionStore } from '@/store/session';
import { notificationsApi, type NotificationsApi } from './api';

/** How many notifications the student has not opened, for the badge on the bell. Kept in memory: the server is the truth. */
export const useUnreadStore = create<{ unread: number; loaded: boolean; set: (n: number) => void }>((set) => ({ unread: 0, loaded: false, set: (unread) => set({ unread, loaded: true }) }));

/**
 * Keeps the bell's number fresh: it asks the server when the bell first appears, when the app comes back to the front and
 * when something in the forum changes. With no connection (or no account yet) the number simply stays as it was.
 * Returns the number to show.
 */
export function useUnreadCount(api: NotificationsApi = notificationsApi): number {
  const unread = useUnreadStore((s) => s.unread);
  const signedIn = useSessionStore((s) => s.signedIn);
  const version = useForumSignal((s) => s.version);

  useEffect(() => {
    if (!signedIn) {
      useUnreadStore.getState().set(0);
      return;
    }
    let stale = false;
    const refresh = () =>
      api.unread().then(
        (n) => {
          if (!stale) useUnreadStore.getState().set(n);
        },
        () => undefined,
      );
    refresh();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => {
      stale = true;
      sub.remove();
    };
  }, [api, signedIn, version]);

  return unread;
}
