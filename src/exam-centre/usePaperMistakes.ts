import { useMemo } from 'react';

import type { PastPaper } from '@/data/past-questions';
import type { ExamResult } from '@/exams/types';
import { mistakeKey, useMistakesStore } from '@/store/mistakes';

/** The questions missed in this exam that are still in the mistakes pile, and the review that asks just those. */
export function usePaperMistakes(paper: PastPaper | undefined, result: ExamResult | null) {
  const items = useMistakesStore((s) => s.items);
  return useMemo(() => {
    const count = !paper || !result ? 0 : result.answers.filter((m) => !m.right && paper.questions[m.idx] && items[mistakeKey(paper.id, paper.questions[m.idx].id)]).length;
    return { count, href: { pathname: '/quiz' as const, params: { mode: 'mistakes', from: paper?.id ?? '' } } };
  }, [items, paper, result]);
}
