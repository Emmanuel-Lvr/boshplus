import type { ExamResult } from '@/exams/types';

/** The one line under a marked paper's headline, and nothing in it that the marks do not show. */

/** Below this share a topic is worth starting with. */
const TOPIC_OK = 0.7;
/** A best score is only celebrated from half marks. */
const BEST_FROM = 50;

export type ResultLine = { kind: 'perfect' } | { kind: 'best' } | { kind: 'topic'; topic: string } | { kind: 'first' } | { kind: 'plain' };

/** The topic with the lowest share right, from at least two questions, when it is low enough to say so. */
export function topicToStart(topics: ExamResult['topics']): string | null {
  const low = topics.filter((x) => x.total >= 2 && x.right / x.total < TOPIC_OK).sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total)[0];
  return low?.topic ?? null;
}

/** `earlier` is the percentages of the exams handed in before this one in the same subject. */
export function resultLine({ pct, missed, earlier, topics }: { pct: number; missed: number; earlier: readonly number[]; topics: ExamResult['topics'] }): ResultLine {
  if (missed === 0) return { kind: 'perfect' };
  if (pct >= BEST_FROM && earlier.length > 0 && pct > Math.max(...earlier)) return { kind: 'best' };
  const topic = topicToStart(topics);
  if (topic) return { kind: 'topic', topic };
  return earlier.length ? { kind: 'plain' } : { kind: 'first' };
}
