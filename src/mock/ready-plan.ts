import { addDays } from '@/lib/progress';

/**
 * "Get ready": the days up to Mock Exam Day, one small thing each. The same day always has the same thing (it depends on how many
 * days are left), and a day counts as done only when the student really studied on it.
 */

export type ReadyTask = 'warm' | 'lesson' | 'fix' | 'practice' | 'paper' | 'rest' | 'check' | 'exam';

export interface ReadyDay {
  date: string;
  /** Its place from the start, counted from 1. */
  n: number;
  task: ReadyTask;
  /** Which subject: the one that needs it most, or another one of the ticket. */
  subject: 'weak' | 'other';
  state: 'done' | 'missed' | 'today' | 'next';
}

/** Circles on the path. */
export const PATH = 12;

/** By days left: 11 is a warm-up, 0 is the exam. Further away the ten in the middle repeat. */
const BY_LEFT: Record<number, [ReadyTask, 'weak' | 'other']> = {
  11: ['warm', 'weak'], 10: ['lesson', 'weak'], 9: ['fix', 'weak'], 8: ['practice', 'weak'], 7: ['lesson', 'other'], 6: ['paper', 'weak'],
  5: ['rest', 'weak'], 4: ['fix', 'weak'], 3: ['practice', 'weak'], 2: ['paper', 'other'], 1: ['check', 'weak'], 0: ['exam', 'weak'],
};
const taskFor = (left: number) => BY_LEFT[left <= 11 ? Math.max(0, left) : ((left - 2) % 10) + 2];

const gap = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * The days on the path. `from`: the day the student started. With more days than circles, the path moves along with them and the
 * last circle is always the exam.
 */
export function readyDays(o: { exam: string; from: string; today: string; studied: (date: string) => boolean; hasMistakes: boolean }): { days: ReadyDay[]; total: number } {
  const from = o.from > o.exam ? o.exam : o.from;
  const total = gap(from, o.exam) + 1;
  const count = Math.min(PATH, total);
  const first = total <= PATH ? 0 : Math.min(total - PATH, Math.max(0, gap(from, o.today) - 3));
  const days = Array.from({ length: count }, (_, i): ReadyDay => {
    const at = i === count - 1 ? total - 1 : first + i;
    const date = addDays(from, at);
    const [task, subject] = taskFor(total - 1 - at);
    const past = date < o.today;
    const done = task !== 'exam' && date <= o.today && (o.studied(date) || (task === 'rest' && past));
    return { date, n: at + 1, task: task === 'fix' && !o.hasMistakes && !past ? 'practice' : task, subject, state: done ? 'done' : date === o.today ? 'today' : past ? 'missed' : 'next' };
  });
  return { days, total };
}
