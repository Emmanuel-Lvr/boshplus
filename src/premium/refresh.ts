import { useEffect } from 'react';
import { AppState } from 'react-native';

import { CommunityError } from '@/community/api';
import { onAuthChange } from '@/sync/auth';
import { premiumApi, type PremiumApi } from './api';
import { usePremiumStore } from './store';

/**
 * Asks the server whether the student has Premium and remembers the answer. A failed call (no signal, a busy server) leaves
 * what the phone already knows alone: Premium does not vanish because the student is offline. Resolves to what happened.
 */
export async function refreshPremium(api: PremiumApi = premiumApi): Promise<'updated' | 'kept' | 'signed-out'> {
  try {
    usePremiumStore.getState().setFromServer(await api.get());
    return 'updated';
  } catch (e) {
    return e instanceof CommunityError && e.status === 401 ? 'signed-out' : 'kept';
  }
}

/** Keeps the phone's idea of Premium fresh: when the app opens, when it comes back to the front, and when someone signs in or out. */
export function usePremiumRefresh(api: PremiumApi = premiumApi): void {
  useEffect(() => {
    void refreshPremium(api);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPremium(api);
    });
    const stopAuth = onAuthChange(() => void refreshPremium(api));
    return () => {
      app.remove();
      stopAuth();
    };
  }, [api]);
}
