import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { refreshInvites, useInvite, type InviteOutcome } from './store';

/** The student's invitations: the last known answer at once, then a fresh one when the screen opens and when the app comes back. */
export function useInvites(everyMs?: number) {
  const state = useInvite((s) => s.state);
  const [outcome, setOutcome] = useState<InviteOutcome | null>(null);
  const refresh = useCallback(
    () =>
      refreshInvites().then((o) => {
        setOutcome(o);
        return o;
      }),
    [],
  );
  useEffect(() => {
    void refresh();
    const app = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    const timer = everyMs ? setInterval(() => void refresh(), everyMs) : undefined;
    return () => {
      app.remove();
      clearInterval(timer);
    };
  }, [refresh, everyMs]);
  return { state, outcome, refresh };
}
