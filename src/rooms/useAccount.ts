import { useSyncExternalStore } from 'react';

import { getAuthProvider, onAuthChange } from '@/sync/auth';

/** The signed-in account's id, or null when there is no account (study rooms with friends need one; studying alone does not). */
export function useAccountId(): string | null {
  return useSyncExternalStore(
    onAuthChange,
    () => getAuthProvider()?.userId() ?? null,
    () => null,
  );
}
