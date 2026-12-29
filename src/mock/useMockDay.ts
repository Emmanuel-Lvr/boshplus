import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useAcademicProfile } from '@/store/academic';

import { freshenMockDay } from './keep-fresh';
import { sitsOf } from './rules';
import { serverNow, useMock } from './store';
import type { MockOutcome } from './sync';

/** The exam day of the student's own course, the papers they opened, and the server's time, which moves every `tickMs`. */
export function useMockDay(tickMs = 15_000) {
  const path = useAcademicProfile().path;
  const saved = useMock((s) => s.day);
  const local = useMock((s) => s.sits);
  const day = saved?.path === path ? saved : null;
  const sits = useMemo(() => (day ? sitsOf(day, local) : {}), [day, local]);
  const [now, setNow] = useState(() => serverNow());
  const [outcome, setOutcome] = useState<MockOutcome | null>(null);

  const refresh = useCallback(
    () =>
      freshenMockDay(true).then((o) => {
        setOutcome(o);
        setNow(serverNow());
        return o;
      }),
    [],
  );
  useEffect(() => {
    void freshenMockDay().then((o) => {
      setOutcome(o);
      setNow(serverNow());
    });
  }, [path]);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), tickMs);
    const app = AppState.addEventListener('change', (s) => s === 'active' && setNow(serverNow()));
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, [tickMs]);
  return { day, sits, now, outcome, refresh };
}
