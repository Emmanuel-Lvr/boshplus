import { addDays } from '@/lib/progress';

import type { MockResult } from './types';

/** "My plan after the mock": the wrong answers sorted by topic, worst first, and four weeks made from them. */

export interface TopicPile {
  topic: string;
  wrong: number;
}
export type PlanWeek = { kind: 'topic'; topic: string } | { kind: 'fix' } | { kind: 'paper' };

/** Topics with wrong answers. Equal counts: the topic with the fewer right answers first. */
export function pilesOf(r: Pick<MockResult, 'topics'>): TopicPile[] {
  return r.topics
    .filter((t) => t.right < t.total)
    .map((t) => ({ topic: t.topic, wrong: t.total - t.right, share: t.right / t.total }))
    .sort((a, b) => b.wrong - a.wrong || a.share - b.share || a.topic.localeCompare(b.topic))
    .map(({ topic, wrong }) => ({ topic, wrong }));
}

/** The boxes the crosses drop into: at most `max`, the small topics together in the last one (`topic` null). */
export function boxesOf(piles: TopicPile[], max = 4): { topic: string | null; wrong: number }[] {
  if (piles.length <= max) return piles;
  return [...piles.slice(0, max - 1), { topic: null, wrong: piles.slice(max - 1).reduce((n, p) => n + p.wrong, 0) }];
}

export function weeksOf(piles: TopicPile[]): PlanWeek[] {
  const topic = (i: number): PlanWeek => ({ kind: 'topic', topic: piles[i].topic });
  if (piles.length === 0) return [];
  return [topic(0), piles.length > 1 ? topic(1) : { kind: 'fix' }, piles.length > 1 ? { kind: 'fix' } : topic(0), { kind: 'paper' }];
}

/** Which of the four weeks a day falls in, 0 to 3, from the day the plan was added. */
export function weekNow(from: string, today: string): number {
  for (let i = 1; i < 4; i++) if (today < addDays(from, i * 7)) return i - 1;
  return 3;
}

/** The weekly goal that covers so many minutes a day, in the app's steps of 30. */
export const weeklyFor = (minutesADay: number) => Math.ceil((minutesADay * 7) / 30) * 30;

/** The marks in one fifth of the paper, as the server counts them. */
export function bandOf(band: number, max: number): [number, number] {
  return [Math.ceil((band * max) / 5), band === 4 ? max : Math.ceil(((band + 1) * max) / 5) - 1];
}
export const myBand = (score: number, max: number) => Math.min(4, Math.floor((score * 5) / max));
