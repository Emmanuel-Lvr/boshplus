import type { PastPaper } from '@/data/past-questions';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useUserStore } from '@/store/user';

import { examXp } from './rules';
import { useExams } from './store';
import type { ExamResult } from './types';

/**
 * What a handed-in exam gives, once: XP and the streak (as for a practice paper), the paper's best score, and every question
 * missed (wrong or left empty) into the mistake bank. Uses the phone's own marking, which the server repeats on the same answers.
 */
export function rewardAttempt(clientId: string, paper: PastPaper): void {
  const a = useExams.getState().attempts[clientId];
  if (!a || a.status !== 'handed_in' || a.rewarded || !a.result) return;
  const r = a.result;
  useExams.getState().markRewarded(clientId);
  useUserStore.getState().completeSession({ academicPath: paper.academicPath, xp: examXp(r), answered: r.right + r.wrong, correct: r.right, source: 'paper' });
  usePapersStore.getState().finish({
    paperId: paper.id,
    correct: r.right,
    total: paper.questions.length,
    answers: a.answers.map((c) => c ?? -1),
    seconds: Math.max(0, Math.round(((a.handedInAt ?? a.startedAt) - a.startedAt) / 1000)),
  });
  if (!goesToMistakes(r)) return;
  const { record } = useMistakesStore.getState();
  r.answers.forEach((m) => {
    const q = paper.questions[m.idx];
    if (q && !m.right) record(paper.id, q.id, m.choice ?? NO_ANSWER);
  });
}

/** `lastPicked` of a question that was left empty: no option has this place. */
export const NO_ANSWER = -1;

/** A paper that was opened and left with no answer at all says nothing about what the student gets wrong. */
export const goesToMistakes = (r: Pick<ExamResult, 'right' | 'wrong'>) => r.right + r.wrong > 0;
