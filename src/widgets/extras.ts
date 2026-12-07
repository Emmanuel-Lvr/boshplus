import { hashString } from '@/content';
import { addDays, dayKey } from '@/lib/progress';
import type { Card } from '@/srs/cards';
import { buildQueue, type CardState } from '@/srs/schedule';
import type { BankQuestion } from '@/questions/bank';

/**
 * What the three smaller BoshPlus widgets show: Revision (the flashcards to go through today), Exam countdown (the days left and how
 * far through each course the student is) and Ollie's question (one question a day from the lessons they finished). Pure: no
 * React, no storage, no native code. Every number is the app's own: the revision queue is Revise's (`buildQueue`), the exam date is
 * the one on the student's profile, the questions are the ones already saved in their question bank. Nothing is invented: when there
 * is nothing real to show, the widget says what to do to get it.
 */

/** Short, plain text for a widget: no `**bold**` markup, no line breaks. */
export const plain = (text: string) => text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

/* ------------------------------------------------------------------ Revision */

export interface RevisionWidgetProps {
  /** due = cards to revise today; clear = all done for now; empty = no finished lesson yet; signedOut = nobody signed in. */
  state: 'due' | 'clear' | 'empty' | 'signedOut';
  /** Cards in today's revision session (due reviews plus today's new cards, as Revise counts them). */
  count: number;
  /** "cards today" / "card today". */
  countWords: string;
  /** The next card's lesson ("QUADRATIC EQUATIONS") and its front, for the medium card. */
  cardLabel?: string;
  cardFront?: string;
  /** For the states without cards: one friendly line. */
  message: string;
  /** The lock-screen line. */
  line: string;
  url: string;  /** File URL of Ollie's picture, filled in when the snapshot is sent to the widget. */
  mascot?: string;
}

export interface RevisionInput {
  signedIn: boolean;
  /** The student's revision deck (their path's cards, as Revise builds it). */
  cards: readonly Card[];
  states: Record<string, CardState>;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "tomorrow", "on Mon", or "in 9 days", for the next day a card falls due. */
export function whenDue(next: string, today: string): string {
  if (next === addDays(today, 1)) return 'tomorrow';
  for (let i = 2; i <= 6; i += 1) {
    if (next === addDays(today, i)) {
      const [y, m, d] = next.split('-').map(Number);
      return `on ${WEEKDAY[new Date(y, m - 1, d).getDay()]}`;
    }
  }
  const [y, m, d] = next.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return `in ${Math.round((new Date(y, m - 1, d).getTime() - new Date(ty, tm - 1, td).getTime()) / 86_400_000)} days`;
}

export function revisionPropsAt(input: RevisionInput, at: Date): RevisionWidgetProps {
  const url = 'boshplus://revise';
  if (!input.signedIn) return { state: 'signedOut', count: 0, countWords: 'cards today', message: 'Open BoshPlus to start revising.', line: 'Open BoshPlus', url: 'boshplus://' };
  if (input.cards.length === 0) {
    return { state: 'empty', count: 0, countWords: 'cards today', message: 'Finish a lesson and its flashcards land here.', line: 'Finish a lesson first', url: 'boshplus://learn' };
  }
  const today = dayKey(at);
  const q = buildQueue(input.cards, input.states, today);
  const count = q.due.length + q.fresh.length;
  if (count === 0) {
    const later = q.nextDue ? `Next cards ${whenDue(q.nextDue, today)}.` : 'Finish another lesson for new cards.';
    return { state: 'clear', count: 0, countWords: 'cards today', message: `All caught up! ${later}`, line: q.nextDue ? `Next cards ${whenDue(q.nextDue, today)}` : 'All caught up', url };
  }
  const next = q.due[0] ?? q.fresh[0];
  return {
    state: 'due',
    count,
    countWords: count === 1 ? 'card today' : 'cards today',
    cardLabel: clip(plain(next.lessonTitle).toUpperCase(), 28),
    cardFront: clip(plain(next.front), 90),
    message: '',
    line: `Next: ${clip(plain(next.lessonTitle), 24)}`,
    url,
  };
}

/* ------------------------------------------------------------------ Exam countdown */

export interface ExamSubject {
  name: string;
  /** 0–100, whole numbers. */
  pct: number;
  /** The course's light accent, readable on the dark card. */
  color: string;
}

export interface ExamWidgetProps {
  /** countdown = days left; today = exam day; noDate = no exam date (or it has passed); signedOut = nobody signed in. */
  state: 'countdown' | 'today' | 'noDate' | 'signedOut';
  /** "GCE O/L". */
  exam: string;
  /** "JUNE 2027". */
  dateLabel: string;
  days: number;
  /** "DAYS TO GO" / "DAY TO GO". */
  daysWords: string;
  /** Lessons finished across the student's courses, 0–100. */
  coursePct: number;
  /** Up to three of the student's courses with their progress. */
  subjects: ExamSubject[];
  message: string;
  url: string;  /** File URL of Ollie's picture, filled in when the snapshot is sent to the widget. */
  mascot?: string;
}

export interface ExamInput {
  signedIn: boolean;
  /** "GCE O/L". */
  exam: string;
  /** ISO date (yyyy-mm-dd) of the exam, if the student set one. */
  examDate?: string;
  /** The student's courses: lessons finished and in all. */
  courses: { name: string; color: string; done: number; total: number }[];
}

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

/** Whole days from `at`'s day to the exam day (0 on the day itself). */
export function daysToExam(isoDate: string, at: Date): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const today = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  return Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000);
}

export function examPropsAt(input: ExamInput, at: Date): ExamWidgetProps {
  const empty = { exam: input.exam, dateLabel: '', days: 0, daysWords: 'DAYS TO GO', coursePct: 0, subjects: [] as ExamSubject[] };
  if (!input.signedIn) return { ...empty, state: 'signedOut', exam: 'BoshPlus', message: 'Open BoshPlus to set your exam date.', url: 'boshplus://' };
  const done = input.courses.reduce((n, c) => n + c.done, 0);
  const total = input.courses.reduce((n, c) => n + c.total, 0);
  const coursePct = total > 0 ? Math.round((done / total) * 100) : 0;
  const subjects = input.courses.filter((c) => c.total > 0).slice(0, 3).map((c) => ({ name: c.name, pct: Math.round((c.done / c.total) * 100), color: c.color }));
  const days = input.examDate ? daysToExam(input.examDate, at) : -1;
  if (!input.examDate || days < 0) {
    return { ...empty, coursePct, subjects, state: 'noDate', message: 'Add your exam date to start the countdown.', url: 'boshplus://academic-profile' };
  }
  const [y, m] = input.examDate.split('-').map(Number);
  const base = { exam: input.exam, dateLabel: `${MONTHS[m - 1]} ${y}`, days, coursePct, subjects, url: 'boshplus://academic-profile' };
  if (days === 0) return { ...base, state: 'today', daysWords: 'EXAM DAY', message: 'Exam day. You have got this!' };
  return { ...base, state: 'countdown', daysWords: days === 1 ? 'DAY TO GO' : 'DAYS TO GO', message: '' };
}

/* ------------------------------------------------------------------ Ollie's question */

export interface QuestionOption {
  letter: string;
  text: string;
  /** Opens the question in the app with this answer picked. */
  url: string;
}

export interface QuestionWidgetProps {
  /** ask = a question to answer; empty = no saved questions yet; signedOut = nobody signed in. */
  state: 'ask' | 'empty' | 'signedOut';
  /** "BIOLOGY". */
  label: string;
  prompt: string;
  options: QuestionOption[];
  message: string;
  url: string;  /** File URL of Ollie's picture, filled in when the snapshot is sent to the widget. */
  mascot?: string;
}

export interface QuestionCandidate {
  question: BankQuestion;
  /** The subject it comes from ("Biology"). */
  subject: string;
}

export interface QuestionInput {
  signedIn: boolean;
  /** Saved questions from the lessons the student finished, in any order. */
  candidates: readonly QuestionCandidate[];
}

/** The app screen that shows the question of the day (and checks a picked answer). */
export const questionLink = (id: string, pick?: number) => `boshplus://daily-question?q=${encodeURIComponent(id)}${pick === undefined ? '' : `&pick=${pick}`}`;

/** Today's question: the same all day, a different one each day, chosen from the saved ones by the date. */
export function pickQuestion(candidates: readonly QuestionCandidate[], today: string): QuestionCandidate | undefined {
  if (candidates.length === 0) return undefined;
  const sorted = [...candidates].sort((a, b) => a.question.id.localeCompare(b.question.id));
  return sorted[(hashString(today) >>> 0) % sorted.length];
}

export function questionPropsAt(input: QuestionInput, at: Date): QuestionWidgetProps {
  if (!input.signedIn) return { state: 'signedOut', label: '', prompt: '', options: [], message: 'Open BoshPlus and Ollie will ask you a question a day.', url: 'boshplus://' };
  const pick = pickQuestion(input.candidates, dayKey(at));
  if (!pick) return { state: 'empty', label: '', prompt: '', options: [], message: 'Finish a lesson and Ollie will quiz you on it here.', url: 'boshplus://learn' };
  const { question, subject } = pick;
  return {
    state: 'ask',
    label: plain(subject).toUpperCase(),
    prompt: clip(plain(question.prompt), 110),
    options: question.options.slice(0, 4).map((text, i) => ({ letter: 'ABCD'[i], text: clip(plain(text), 26), url: questionLink(question.id, i) })),
    message: '',
    url: questionLink(question.id),
  };
}

/** Times a day-based widget changes by itself: now, and each of the next few midnights. */
export function midnights(now: Date, days = 3): Date[] {
  return [now, ...Array.from({ length: days }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i + 1, 0, 0, 5))];
}

/** A schedule of snapshots at `times`, leaving out any that would look exactly like the one before. */
export function dailyTimeline<P>(propsAt: (at: Date) => P, now: Date, days = 3): { date: Date; props: P }[] {
  const entries: { date: Date; props: P }[] = [];
  let previous = '';
  for (const date of midnights(now, days)) {
    const props = propsAt(date);
    const text = JSON.stringify(props);
    if (text === previous) continue;
    previous = text;
    entries.push({ date, props });
  }
  return entries;
}
