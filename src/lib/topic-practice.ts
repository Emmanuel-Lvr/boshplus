import type { PracticeTopic } from './practice';

/** Pure rules for the topic practice screen: how a topic is named, found and remembered. No React or storage in here. */

/** What the student did on one topic, kept on this phone. */
export interface TopicRecord {
  title: string;
  subjectId: string;
  subjectName: string;
  /** Best score in a set, as right answers out of `total`. */
  best: number;
  total: number;
  /** The latest set. */
  last: number;
  attempts: number;
  /** When it was last practised (ms). */
  at: number;
}

/** One topic is one subject and one title (an own topic typed by the student has the same key shape). */
export const topicKey = (subjectId: string, title: string): string => `${subjectId}|${title.trim().toLowerCase()}`;

/**
 * "Pure Mathematics: Calculus" is an area and a topic. The card shows the area small above and the topic big, so a long list of
 * topics from one subject reads at a glance. A title with no short "area:" in front is all topic.
 */
export function splitTitle(title: string): { area: string | null; name: string } {
  const at = title.indexOf(': ');
  if (at > 0 && at <= 40 && title.length > at + 2) return { area: title.slice(0, at).trim(), name: title.slice(at + 2).trim() };
  return { area: null, name: title };
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The topics that contain every word typed, in the title or the hint (accents and capitals ignored). All of them for an empty search. */
export function filterTopics(topics: readonly PracticeTopic[], query: string): PracticeTopic[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...topics];
  return topics.filter((t) => {
    const hay = norm(`${t.title} ${t.hint ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/** The record after one more set: the best score only ever goes up (by share of right answers). */
export function withSet(prev: TopicRecord | undefined, set: { title: string; subjectId: string; subjectName: string; score: number; total: number; at: number }): TopicRecord {
  const better = !prev || prev.total === 0 || set.score / set.total > prev.best / prev.total;
  return {
    title: set.title,
    subjectId: set.subjectId,
    subjectName: set.subjectName,
    best: better ? set.score : prev!.best,
    total: better ? set.total : prev!.total,
    last: set.score,
    attempts: (prev?.attempts ?? 0) + 1,
    at: set.at,
  };
}

/** The most recently practised topics, newest first. */
export const recentTopics = (history: Record<string, TopicRecord>, limit: number): TopicRecord[] => Object.values(history).sort((a, b) => b.at - a.at).slice(0, limit);

/** How a score reads: "great" from 80%, "good" from 50%, otherwise "keep". */
export const bandFor = (score: number, total: number): 'great' | 'good' | 'keep' => {
  const pct = total > 0 ? score / total : 0;
  return pct >= 0.8 ? 'great' : pct >= 0.5 ? 'good' : 'keep';
};
