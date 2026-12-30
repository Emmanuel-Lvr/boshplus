import { useState } from 'react';

import type { RoomState } from '@/rooms/quiz/types';

/** What everyone had before the question that has just been marked. */
export type Before = Record<string, number>;

/**
 * Remembers the scores from before each reveal, so the race and the tug of war can show the points arriving. The server only
 * says the new scores; yours can be worked out from the reveal, and someone never seen before starts where they are now.
 */
export function useBefore(state: RoomState | null): Before {
  const [held, setHeld] = useState<{ key: string; scores: Before }>({ key: '', scores: {} });
  const key = state?.question ? `${state.room.sessionId}:${state.question.index}` : '';
  const open = state && ['countdown', 'question', 'locked', 'next'].includes(state.room.status);
  if (open && key && held.key !== key) setHeld({ key, scores: Object.fromEntries(state.players.map((p) => [p.pid, p.score])) });
  const scores: Before = {};
  for (const p of state?.players ?? []) scores[p.pid] = Math.min(p.score, (held.key === key ? held.scores[p.pid] : undefined) ?? (p.you && state?.reveal?.you ? p.score - state.reveal.you.points : p.score));
  return scores;
}
