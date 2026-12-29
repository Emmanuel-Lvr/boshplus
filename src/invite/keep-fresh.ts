import { AppState } from 'react-native';

import { useSyncStore } from '@/sync/state';

import { refreshInvites, useInvite } from './store';

/**
 * Hands in a code from sign-up and keeps the gift up to date while the student is signed in: when the app opens or comes back,
 * and after a backup when a gift is waiting for it (a finished lesson opens it once it reaches the account).
 */
export function startInvites(): () => void {
  void refreshInvites();
  const app = AppState.addEventListener('change', (state) => state === 'active' && void refreshInvites());
  const sync = useSyncStore.subscribe((now, before) => {
    if (now.lastSyncedAt === before.lastSyncedAt || now.lastSyncedAt === null) return;
    const { pending, state } = useInvite.getState();
    if (pending || !state || state.gift?.status === 'waiting') void refreshInvites();
  });
  return () => {
    app.remove();
    sync();
  };
}
