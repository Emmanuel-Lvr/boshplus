import { dayKey } from '@/lib/progress';
import type { TopicRecord } from '@/lib/topic-practice';
import type { CardState } from '@/srs/schedule';

/** What the student finished today, for the goal-done card. Everything is counted from what the phone already keeps. */
export interface DoneToday {
  cards: number;
  mistakes: number;
  lessons: number;
  /** Today's topic drills, newest first, at most two. */
  drills: { topic: string; right: number; total: number }[];
}

export function doneToday(
  from: { cards: Readonly<Record<string, CardState>>; fixed: { day: string; n: number } | null; drills: Readonly<Record<string, TopicRecord>>; lessons: number },
  today: string = dayKey(),
): DoneToday {
  return {
    cards: Object.values(from.cards).filter((c) => c.last === today).length,
    mistakes: from.fixed?.day === today ? from.fixed.n : 0,
    lessons: from.lessons,
    drills: Object.values(from.drills)
      .filter((d) => dayKey(new Date(d.at)) === today)
      .sort((a, b) => b.at - a.at)
      .slice(0, 2)
      .map((d) => ({ topic: d.title, right: d.last, total: d.total })),
  };
}
