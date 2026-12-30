import { mistakeKey, useMistakesStore } from '@/store/mistakes';
import { useUserStore } from '@/store/user';

import { mockApi, type MockApi } from './api';
import { mockXp } from './rules';
import { useMock } from './store';
import type { MockResult } from './types';

/** Where this paper's wrong answers live in the mistakes pile (a saved question's key starts with the path). */
export const mockBank = (r: Pick<MockResult, 'path' | 'paper'>) => `${r.path}|mock|${r.paper}`;

const newToken = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;

/** Opening the envelope: every wrong answer goes to the mistakes pile, and the XP is asked for. */
export function rewardMock(result: MockResult, label: string, api: MockApi = mockApi): void {
  const { rewarded, markRewarded, setClaim } = useMock.getState();
  if (rewarded.includes(result.paper)) return;
  markRewarded(result.paper);
  const { items, record } = useMistakesStore.getState();
  // A paper handed in with nothing on it says nothing about what the student gets wrong.
  const tried = result.score > 0 || result.wrong.some((w) => w.choice !== null);
  for (const w of tried ? result.wrong : []) {
    const id = `q${w.idx + 1}`;
    if (items[mistakeKey(mockBank(result), id)]) continue;
    record(mockBank(result), id, w.choice ?? -1, { question: { prompt: w.prompt, options: w.options, correct: w.correct, explanation: w.explanation }, subjectId: result.subjectId, label });
  }
  if (result.score > 0) {
    setClaim(result.paper, newToken());
    void claimXp(api);
  }
}

/** The server's word that another opening of this envelope already had the XP. */
export const NOT_OURS = 'no';

const asking = new Set<string>();

/**
 * Gives the XP of the envelopes opened here, once per paper and account: the server remembers the first opening, so signing out
 * and in again gives nothing twice. Without signal it waits, and is asked again the next time the app opens.
 */
export async function claimXp(api: MockApi = mockApi): Promise<void> {
  const { claims, results } = useMock.getState();
  for (const [paper, token] of Object.entries(claims)) {
    const result = results[paper];
    if (!token || token === NOT_OURS || !result || asking.has(paper)) continue;
    asking.add(paper);
    try {
      const first = await api.claim(paper, token);
      if (useMock.getState().claims[paper] !== token) continue; // signed out meanwhile
      useMock.getState().setClaim(paper, first ? '' : NOT_OURS);
      if (first) useUserStore.getState().grantXp(mockXp(result.score));
    } catch {
      // No signal: it stays on the list.
    } finally {
      asking.delete(paper);
    }
  }
}
