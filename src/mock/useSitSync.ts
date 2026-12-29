import { useEffect, useRef, useState } from 'react';

import { useOnline } from '@/lessons/online';

import { pendingAnswers } from './rules';
import { useMock } from './store';
import { syncSit } from './sync';

const QUIET_MS = 3_000;
const RETRY_MS = 15_000;
const BACK_MS = 3_500;

/**
 * Sends the answers of an open paper as they are given: a little after the last one, again while anything is waiting, and at once
 * when the signal comes back. Says whether they are getting through ('back' for a moment after they had not been).
 */
export function useSitSync(paper: string): 'ok' | 'gone' | 'back' {
  const online = useOnline();
  const seq = useMock((s) => s.sits[paper]?.seq ?? 0);
  const [net, setNet] = useState<'ok' | 'gone' | 'back'>('ok');
  const lost = useRef(false);

  useEffect(() => {
    let live = true;
    if (!online) lost.current = true;
    const send = async () => {
      const outcome = await syncSit(paper);
      if (!live) return;
      const s = useMock.getState().sits[paper];
      if (outcome === 'offline') {
        lost.current = true;
        setNet('gone');
      } else if (outcome === 'ok' && lost.current && s && pendingAnswers(s).length === 0) {
        lost.current = false;
        setNet('back');
      }
    };
    const soon = setTimeout(() => void send(), lost.current && online ? 0 : QUIET_MS);
    const again = setInterval(() => {
      const s = useMock.getState().sits[paper];
      if (s && (lost.current || pendingAnswers(s).length > 0)) void send();
    }, RETRY_MS);
    return () => {
      live = false;
      clearTimeout(soon);
      clearInterval(again);
    };
  }, [online, paper, seq]);

  useEffect(() => {
    if (net !== 'back') return;
    const id = setTimeout(() => setNet((n) => (n === 'back' ? 'ok' : n)), BACK_MS);
    return () => clearTimeout(id);
  }, [net]);

  return online || net === 'back' ? net : 'gone';
}
