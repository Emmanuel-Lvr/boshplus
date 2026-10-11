import { seeded, shuffled } from '../game/random';

import type { Challenge } from './challenges';

/**
 * "Arrange the lines": the lines of a worked answer are shuffled and the student puts them back in order, by tapping. It is
 * made from the answers every challenge already has, so each puzzle is known to be a working program.
 */

export interface PuzzleLine {
  /** Position in the worked answer, so two lines with the same text stay apart. */
  id: number;
  text: string;
}

export interface Puzzle {
  challengeId: string;
  /** Lines that are part of every C++ program (`#include`, `using namespace`): shown in place, not part of the puzzle. */
  fixed: string[];
  /** The lines to arrange, in the right order. */
  lines: PuzzleLine[];
  /** The same lines, shuffled (never in the right order). */
  pieces: PuzzleLine[];
}

const FIXED = /^\s*(#include\b|using\s+namespace\b)/;

export const MIN_PUZZLE_LINES = 3;
export const MAX_PUZZLE_LINES = 12;

/** Splits a worked answer into the lines of the header and the lines to arrange (blank lines are dropped). */
export function splitAnswer(code: string): { fixed: string[]; lines: string[] } {
  const fixed: string[] = [];
  const lines: string[] = [];
  for (const raw of code.replace(/\r/g, '').split('\n')) {
    if (raw.trim() === '') continue;
    if (FIXED.test(raw)) fixed.push(raw.replace(/\s+$/, ''));
    else lines.push(raw.replace(/\s+$/, ''));
  }
  return { fixed, lines };
}

/** Can this challenge be made into a puzzle? SQL answers are a single statement, so they are left out. */
export function canArrange(c: Challenge): boolean {
  if (c.language === 'sql') return false;
  const { lines } = splitAnswer(c.solution);
  return lines.length >= MIN_PUZZLE_LINES && lines.length <= MAX_PUZZLE_LINES;
}

/** The puzzle for a challenge: the same one every time, so a student can come back to it. */
export function makePuzzle(c: Challenge): Puzzle | null {
  if (!canArrange(c)) return null;
  const { fixed, lines } = splitAnswer(c.solution);
  const ordered: PuzzleLine[] = lines.map((text, id) => ({ id, text }));
  const rng = seeded(`arrange:${c.id}`);
  let pieces = shuffled(ordered, rng);
  // A shuffle can land on the answer (or on text that reads the same as it): turn it by one until it does not.
  const same = (a: PuzzleLine[]) => a.every((p, i) => p.text === ordered[i].text);
  for (let k = 0; k < ordered.length && same(pieces); k += 1) pieces = [...pieces.slice(1), pieces[0]];
  return { challengeId: c.id, fixed, lines: ordered, pieces };
}

/** The answer area: one slot for each line, in order. A slot is empty until a line is placed in it. */
export type Slots = (PuzzleLine | null)[];

export const emptySlots = (puzzle: Puzzle): Slots => puzzle.lines.map(() => null);

export const isFull = (slots: Slots): boolean => slots.every((s) => s !== null);

/** The lines not placed yet, in their shuffled order (a line taken back returns to the place it started in). */
export const remaining = (slots: Slots, puzzle: Puzzle): PuzzleLine[] => puzzle.pieces.filter((p) => !slots.some((s) => s?.id === p.id));

/**
 * Puts `piece` in slot `target` when that slot is empty, otherwise in the first empty slot. Returns the same array when
 * there is nowhere to put it or the piece is already placed.
 */
export function place(slots: Slots, piece: PuzzleLine, target?: number | null): Slots {
  if (slots.some((s) => s?.id === piece.id)) return slots;
  const at = target !== null && target !== undefined && slots[target] === null ? target : slots.indexOf(null);
  if (at === -1) return slots;
  const next = [...slots];
  next[at] = piece;
  return next;
}

/** Takes the line in slot `index` back (the slot is left empty, so the lines after it stay where they are). */
export function take(slots: Slots, index: number): Slots {
  if (slots[index] === null || slots[index] === undefined) return slots;
  const next = [...slots];
  next[index] = null;
  return next;
}

/** True when every slot reads exactly as the answer does (lines with the same text are interchangeable). */
export const isCorrect = (slots: Slots, puzzle: Puzzle): boolean => slots.length === puzzle.lines.length && slots.every((s, i) => s !== null && s.text === puzzle.lines[i].text);

/** Slots (0-based) that hold a line which is not the one the answer has there. Empty slots are not wrong, just not done. */
export const misplaced = (slots: Slots, puzzle: Puzzle): number[] => slots.flatMap((s, i) => (s !== null && s.text !== puzzle.lines[i]?.text ? [i] : []));

/** How many lines are in the right place right now. */
export const correctCount = (slots: Slots, puzzle: Puzzle): number => slots.filter((s, i) => s !== null && s.text === puzzle.lines[i]?.text).length;

export type Hint =
  /** Slot `slot` holds the wrong line: take it back. */
  | { kind: 'take'; slot: number }
  /** `piece` is the line that belongs in the first empty slot. */
  | { kind: 'place'; slot: number; piece: PuzzleLine };

/**
 * A nudge that does not do the work: the first thing to fix. A wrong line in an earlier slot comes before an empty slot,
 * since placing more lines on top of a mistake does not help.
 */
export function hintFor(slots: Slots, puzzle: Puzzle): Hint | null {
  for (let i = 0; i < slots.length; i += 1) {
    const s = slots[i];
    if (s !== null && s.text !== puzzle.lines[i].text) return { kind: 'take', slot: i };
    if (s === null) {
      const piece = remaining(slots, puzzle).find((p) => p.text === puzzle.lines[i].text);
      return piece ? { kind: 'place', slot: i, piece } : null;
    }
  }
  return null;
}
