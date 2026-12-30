import { currentPaper, daysUntil, phaseOf, stageOf, canBook, type SitView } from './rules';
import type { MockDay, MockPaper } from './types';

/** What the Mock Exam Day card says at this moment, and how far along the four steps (book, get ready, sit it, results) it is. */
export type FaceKind = 'open' | 'booked' | 'tomorrow' | 'today' | 'doors' | 'now' | 'sitting' | 'in' | 'over' | 'results' | 'seen';

export interface Face {
  kind: FaceKind;
  /** The paper the card talks about, when it talks about one. */
  paper: MockPaper | null;
  step: 0 | 1 | 2 | 3;
}

/** `seen`: papers whose envelope the student already opened. */
export function faceOf(day: MockDay, now: number, sits: Record<string, SitView>, seen: readonly string[]): Face {
  const sat = day.papers.filter((p) => sits[p.id]);
  if (stageOf(day, now) === 'results') {
    if (sat.length === 0) return { kind: 'over', paper: null, step: 3 };
    const fresh = sat.find((p) => !seen.includes(p.id));
    return fresh ? { kind: 'results', paper: fresh, step: 3 } : { kind: 'seen', paper: sat[0], step: 3 };
  }
  if (day.seat) {
    const paper = currentPaper(day, now, sits);
    if (paper) {
      const phase = phaseOf(paper, now, sits[paper.id]);
      if (phase === 'sitting') return { kind: 'sitting', paper, step: 2 };
      if (phase === 'doors') return { kind: 'now', paper, step: 2 };
      if (phase === 'waiting') return { kind: 'doors', paper, step: 2 };
      const days = daysUntil(day.day, now);
      return { kind: days <= 0 ? 'today' : days === 1 ? 'tomorrow' : 'booked', paper, step: 1 };
    }
  } else if (day.papers.some((p) => canBook(p, now))) return { kind: 'open', paper: null, step: 0 };
  return sat.length > 0 ? { kind: 'in', paper: null, step: 2 } : { kind: 'over', paper: null, step: 2 };
}

/** How long until a moment, in the unit people would say. */
export function untilOf(at: number, now: number): { unit: 'days' | 'hours' | 'minutes'; n: number } {
  const ms = Math.max(0, at - now);
  const hours = Math.round(ms / 3_600_000);
  if (hours >= 36) return { unit: 'days', n: Math.round(ms / 86_400_000) };
  return hours >= 2 ? { unit: 'hours', n: hours } : { unit: 'minutes', n: Math.max(1, Math.round(ms / 60_000)) };
}
