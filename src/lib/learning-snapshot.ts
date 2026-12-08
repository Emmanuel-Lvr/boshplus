import type { AcademicPath } from '@/academic/types';
import { useMistakesStore } from '@/store/mistakes';
import { useUserStore } from '@/store/user';

/**
 * What Ollie may know about the student's learning, so he can pitch an answer and suggest revision: the topics where the
 * student still has wrong answers to put right, and how many lessons they have finished. Topic names and counts only:
 * no answers, no names, nothing personal. Sent with a question, used for that answer, never stored on the server.
 */
export interface LearningSnapshot {
  weak: { label: string; subjectId?: string; wrong: number }[];
  lessonsDone: number;
}

const OTHER_PATHS = (path: AcademicPath) => (['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const).filter((p) => p !== path);

/** The snapshot for one academic path (mistakes from another path are not included). */
export function learningSnapshot(path: AcademicPath): LearningSnapshot | null {
  const byLabel = new Map<string, { label: string; subjectId?: string; wrong: number }>();
  for (const m of Object.values(useMistakesStore.getState().items)) {
    // AI-written questions are kept under a bank key that starts with the path; past papers carry their own id.
    if (!m.label || OTHER_PATHS(path).some((p) => m.paperId.startsWith(p))) continue;
    const entry = byLabel.get(m.label) ?? { label: m.label, subjectId: m.subjectId, wrong: 0 };
    entry.wrong += Math.max(1, m.wrongCount);
    byLabel.set(m.label, entry);
  }
  const weak = [...byLabel.values()].sort((a, b) => b.wrong - a.wrong).slice(0, 6);
  const lessonsDone = useUserStore.getState().lessonsDone.length;
  if (weak.length === 0 && lessonsDone === 0) return null;
  return { weak, lessonsDone };
}
