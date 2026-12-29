import type { LocalSit } from './store';
import type { MockAnswerEvent, MockDay, MockPaper, MockSit } from './types';

/** Mock Exam Day's hours and small sums, with no screen or network in them. `now` is always the server's time (see `serverNow`). */

const MIN = 60_000;
export const DAY_MS = 86_400_000;
/** Cameroon is one hour ahead of UTC all year. Exam hours are Cameroon hours, whatever the phone's time zone says. */
const WAT = 3_600_000;

export const startsAt = (p: MockPaper) => Date.parse(p.startsAt);
export const endsAt = (p: MockPaper) => startsAt(p) + p.minutes * MIN;
export const doorsCloseAt = (p: MockPaper) => startsAt(p) + p.doors * MIN;
/** The waiting room opens this long before the paper. */
export const WAITING_MS = 30 * MIN;

/** "09:00", in Cameroon. */
export const hour = (at: number | string) => new Date((typeof at === 'string' ? Date.parse(at) : at) + WAT).toISOString().slice(11, 16);
/** The Cameroon date of a moment, YYYY-MM-DD. */
export const dateOf = (at: number | string) => new Date((typeof at === 'string' ? Date.parse(at) : at) + WAT).toISOString().slice(0, 10);
/** Whole days from today to a date, in Cameroon: 0 today, 1 tomorrow. */
export const daysUntil = (day: string, now: number) => Math.round((Date.parse(day) - Date.parse(dateOf(now))) / DAY_MS);

export type PaperPhase =
  | 'before' // more than half an hour to go
  | 'waiting' // the waiting room is open
  | 'doors' // started, doors still open, not opened yet by this student
  | 'closed' // too late to go in, the others are still writing
  | 'sitting' // this student is writing it
  | 'done' // handed in (or time ran out)
  | 'missed'; // over, and never opened: it can be sat now, without a rank

/** Where one paper stands for this student. */
export function phaseOf(p: MockPaper, now: number, sit?: Pick<LocalSit, 'status'> | null): PaperPhase {
  if (sit) return sit.status === 'open' ? 'sitting' : 'done';
  if (now < startsAt(p) - WAITING_MS) return 'before';
  if (now < startsAt(p)) return 'waiting';
  if (now <= doorsCloseAt(p)) return 'doors';
  return now < endsAt(p) ? 'closed' : 'missed';
}

/** What is known about one paper the student opened, on this phone or on another one of theirs. */
export type SitView = Pick<LocalSit, 'status' | 'receivedAt' | 'finishedAt' | 'late' | 'ranked'>;
const fromServer = (s: MockSit): SitView => ({
  status: s.receivedAt ? 'finished' : 'open',
  receivedAt: s.receivedAt ? Date.parse(s.receivedAt) : null,
  finishedAt: s.finishedAt ? Date.parse(s.finishedAt) : null,
  late: s.late,
  ranked: s.receivedAt ? s.ranked : null,
});
/** Every paper opened: this phone's own copy first, because it has answers the server may not have seen. */
export const sitsOf = (day: MockDay, local: Record<string, LocalSit>): Record<string, SitView> => ({
  ...Object.fromEntries(day.sits.map((s) => [s.paper, fromServer(s)])),
  ...Object.fromEntries(day.papers.flatMap((p) => (local[p.id] ? [[p.id, local[p.id]]] : []))),
});

export const subjectName = (p: { subject: string; subjectFr: string | null }, language: 'en' | 'fr') => (language === 'fr' && p.subjectFr ? p.subjectFr : p.subject);

/** The papers on the student's ticket, in the day's order. */
export const myPapers = (day: MockDay) => (day.seat ? day.papers.filter((p) => day.seat!.papers.includes(p.id)) : []);

/** The paper to put in front of the student now: one being written, else the next one that can still be joined. */
export function currentPaper(day: MockDay, now: number, sits: Record<string, Pick<LocalSit, 'status'>>): MockPaper | null {
  const mine = myPapers(day);
  return mine.find((p) => phaseOf(p, now, sits[p.id]) === 'sitting') ?? mine.find((p) => ['before', 'waiting', 'doors'].includes(phaseOf(p, now, sits[p.id]))) ?? null;
}

export type DayStage = 'open' | 'booked' | 'today' | 'marking' | 'results';
/** Which face the card on Practice shows. */
export function stageOf(day: MockDay, now: number): DayStage {
  if (now >= Date.parse(day.resultsAt)) return 'results';
  if (now >= Math.max(...day.papers.map(endsAt))) return 'marking';
  if (!day.seat) return 'open';
  return dateOf(now) === day.day ? 'today' : 'booked';
}

/** Two papers at the same hour: only one of them can be sat. */
export const clash = (a: MockPaper, b: MockPaper) => a.id !== b.id && startsAt(a) < endsAt(b) && startsAt(b) < endsAt(a);

/** Papers whose doors are still open for a booking. */
export const canBook = (p: MockPaper, now: number) => now < doorsCloseAt(p);

/** Room and desk: fifty to a room ("Room 5, desk 14"). `index` counts the desks from 0. */
export function deskOf(seat: number): { room: number; desk: number; index: number } {
  const index = (seat - 1) % 50;
  return { room: Math.floor((seat - 1) / 50) + 1, desk: index + 1, index };
}

/** Changes the server has not confirmed yet. */
export const pendingAnswers = (s: Pick<LocalSit, 'answers' | 'seqs' | 'ats' | 'synced'>): MockAnswerEvent[] =>
  s.seqs.flatMap((seq, idx) => (seq > s.synced ? [{ idx, choice: s.answers[idx] ?? null, seq, at: s.ats[idx] }] : []));

/**
 * How the student is doing against the clock: questions answered compared with where an even pace would be. Null in the first
 * tenth of the paper, when it means nothing yet.
 */
export function paceOf(answered: number, total: number, elapsedMs: number, totalMs: number): { at: number; ahead: number } | null {
  const share = Math.min(1, Math.max(0, elapsedMs / totalMs));
  if (share < 0.1) return null;
  const at = Math.round(share * total);
  return { at, ahead: answered - at };
}

/** XP for the result, once: ten for each right answer, like any exam. */
export const mockXp = (score: number) => score * 10;
