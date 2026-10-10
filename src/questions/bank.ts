import type { AcademicPath } from '@/academic/types';
import type { QuizQuestion } from '@/data/quiz';

import { scopeKey, type BankScope } from './scope';

/** One AI-written question kept on the phone. Only questions that passed the second, blind solve are ever kept. */
export interface BankQuestion {
  /** Content-addressed: the same question always gets the same id, so it is never stored twice. */
  id: string;
  prompt: string;
  options: string[];
  /** Index into `options`. */
  correct: number;
  explanation: string;
  /** A nudge that does not give the answer away. */
  hint?: string;
}

export interface Asked {
  /** How many times the student has been asked it. */
  n: number;
  /** When it was last asked. */
  at: number;
}

/** Everything saved for one scope: the questions, and which of them the student has already been asked. */
export interface BankEntry {
  questions: BankQuestion[];
  asked: Record<string, Asked>;
  /** How many batches have been written: the next "mixed" batch moves along the syllabus by this many. */
  batches: number;
  updatedAt: number;
}

/** Most questions kept per bank. Past this, the ones asked most (and longest ago) are dropped first; unasked ones never are. */
export const MAX_BANK = 40;

export const emptyBank = (): BankEntry => ({ questions: [], asked: {}, batches: 0, updatedAt: 0 });

/** A bank is per path, per language and per scope: the same lesson in French is a different bank. */
export const bankKey = (path: AcademicPath, language: 'en' | 'fr', scope: BankScope): string => `${path}|${language}|${scopeKey(scope)}`;

const normalise = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** FNV-1a over the normalised prompt, in base 36. */
export function questionId(prompt: string): string {
  let h = 0x811c9dc5;
  for (const ch of normalise(prompt)) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193);
  }
  return `g${(h >>> 0).toString(36)}`;
}

/** What the server sends back for each question. */
export interface WrittenQuestion {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  hint?: string;
  verified?: boolean;
}

/** Keeps the well-formed questions that were double-checked: four distinct options, a valid key, an explanation. */
export function toBankQuestions(list: readonly WrittenQuestion[]): BankQuestion[] {
  const out: BankQuestion[] = [];
  for (const q of list) {
    if (q?.verified !== true) continue;
    if (typeof q.prompt !== 'string' || !q.prompt.trim() || typeof q.explanation !== 'string' || !q.explanation.trim()) continue;
    if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some((o) => typeof o !== 'string' || !o.trim())) continue;
    if (new Set(q.options.map(normalise)).size !== 4) continue;
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) continue;
    out.push({ id: questionId(q.prompt), prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation, ...(q.hint?.trim() ? { hint: q.hint.trim() } : {}) });
  }
  return out;
}

/** How many saved questions the student has not been asked yet. */
export const unseenCount = (entry: BankEntry | undefined): number => (entry ? entry.questions.filter((q) => !entry.asked[q.id]).length : 0);

/**
 * Adds a batch, skipping questions already there, and trims the bank back to `max` by dropping the most-asked, oldest-asked first.
 * Questions in `keep` (ids the student's revision schedule is built on) go last among the asked ones: they are the ones a
 * student has studied most, so without this the trim would remove exactly the cards they are in the middle of learning.
 */
export function mergeBank(entry: BankEntry | undefined, incoming: readonly BankQuestion[], now: number, max: number = MAX_BANK, keep: ReadonlySet<string> = new Set()): BankEntry {
  const base = entry ?? emptyBank();
  const have = new Set(base.questions.map((q) => q.id));
  const seenPrompts = new Set(base.questions.map((q) => normalise(q.prompt)));
  const fresh: BankQuestion[] = [];
  for (const q of incoming) {
    const p = normalise(q.prompt);
    if (have.has(q.id) || seenPrompts.has(p)) continue;
    have.add(q.id);
    seenPrompts.add(p);
    fresh.push(q);
  }
  let questions = [...base.questions, ...fresh];
  let asked = base.asked;
  if (questions.length > max) {
    const rank = (q: BankQuestion) => {
      const a = asked[q.id];
      return a ? [1, keep.has(q.id) ? 0 : 1, a.n, -a.at] : [0, 0, 0, 0];
    };
    // Asked ones that are not on the schedule go first (most asked, then asked longest ago), then the scheduled ones.
    // Unasked questions sort last and are never dropped before the rest.
    const drop = new Set(
      [...questions]
        .sort((x, y) => {
          const a = rank(x);
          const b = rank(y);
          return b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || b[3] - a[3];
        })
        .slice(0, questions.length - max)
        .map((q) => q.id),
    );
    questions = questions.filter((q) => !drop.has(q.id));
    asked = Object.fromEntries(Object.entries(asked).filter(([id]) => !drop.has(id)));
  }
  return { questions, asked, batches: base.batches + 1, updatedAt: now };
}

/**
 * `count` questions to ask: the ones asked least often first, then the ones asked longest ago, and in a random order among
 * equals so retakes do not always begin the same way.
 */
export function pick(entry: BankEntry | undefined, count: number, random: () => number = Math.random): BankQuestion[] {
  if (!entry) return [];
  return entry.questions
    .map((q) => ({ q, a: entry.asked[q.id], r: random() }))
    .sort((x, y) => (x.a?.n ?? 0) - (y.a?.n ?? 0) || (x.a?.at ?? 0) - (y.a?.at ?? 0) || x.r - y.r)
    .slice(0, Math.max(0, count))
    .map((x) => x.q);
}

/** Records that the student was asked these questions. */
export function markAsked(entry: BankEntry | undefined, ids: readonly string[], now: number): BankEntry {
  const base = entry ?? emptyBank();
  const asked = { ...base.asked };
  for (const id of ids) {
    if (!base.questions.some((q) => q.id === id)) continue;
    const prev = asked[id];
    asked[id] = { n: (prev?.n ?? 0) + 1, at: now };
  }
  return { ...base, asked, updatedAt: now };
}

/** The start of the latest questions in the bank, which the writer is told not to repeat. */
export function avoidList(entry: BankEntry | undefined, n = 30): string[] {
  return (entry?.questions ?? []).slice(-n).map((q) => q.prompt.slice(0, 90));
}

/** A saved question as the quiz screen wants it. Each is worth 10 XP, like every other question in the app. */
export const toQuiz = (q: BankQuestion): QuizQuestion => ({
  id: q.id,
  prompt: q.prompt,
  options: q.options,
  correct: q.correct,
  explanation: [{ text: q.explanation }],
  xp: 10,
  ...(q.hint ? { tip: q.hint } : {}),
});
