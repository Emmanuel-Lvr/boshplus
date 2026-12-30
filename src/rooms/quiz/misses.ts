import { hashString } from '@/content';
import { useAcademicStore } from '@/store/academic';
import { mistakeKey, useMistakesStore } from '@/store/mistakes';

import type { RoomLevel } from './rules';
import { useQuizRoomPrefs } from './store';
import type { GameQuestion } from './types';

/**
 * The questions a student misses in a battle go to Fix my mistakes. A wrong pick is saved the moment it is marked; at the end
 * the ones that ran out of time follow, so a phone that lost the game halfway still gets them all.
 */

interface Miss {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  choice: number | null;
}
type Where = { level: RoomLevel; subject: string };

/** Fix my mistakes only shows what belongs to the student's own class: a battle from another one is not saved. */
export const inPile = (level: RoomLevel): boolean => useAcademicStore.getState().profile?.path === level;

/** Where a battle's misses live (a saved question's key starts with the class it was asked for). */
const bank = (room: Where) => `${room.level}|battle|${room.subject}`;
const idOf = (prompt: string) => hashString(prompt).toString(36);

function put(room: Where, label: string, m: Miss) {
  useMistakesStore.getState().record(bank(room), idOf(m.prompt), m.choice ?? -1, { question: { prompt: m.prompt, options: m.options, correct: m.correct, explanation: m.explanation }, subjectId: room.subject, label });
}

/** The questions already saved while playing, so drawing the answer twice does not count it twice. */
const live = new Set<string>();

/** A wrong pick, just marked. Says whether it is in the pile. */
export function saveMiss(room: Where, label: string, key: string, m: Miss): boolean {
  if (!inPile(room.level)) return false;
  if (!live.has(key)) {
    live.add(key);
    put(room, label, m);
  }
  return true;
}

/** The end of a game: whatever was missed and is not in the pile yet. Once per game, so a mistake fixed later stays fixed. */
export function saveMisses(room: Where, label: string, sessionId: string, questions: GameQuestion[]): void {
  const prefs = useQuizRoomPrefs.getState();
  if (!inPile(room.level) || prefs.saved.includes(sessionId)) return;
  prefs.markSaved(sessionId);
  // Someone who never answered was not trying: that says nothing about what they get wrong.
  if (!questions.some((q) => q.choice !== null)) return;
  for (const q of questions) {
    if (!q.asked || q.isCorrect === true) continue;
    if (!useMistakesStore.getState().items[mistakeKey(bank(room), idOf(q.prompt))]) put(room, label, q);
  }
}

/** The lowest place a student was in during the game, when they ended higher than that. */
export function climbIn(questions: Pick<GameQuestion, 'rank'>[], end: number): number | null {
  const worst = Math.max(0, ...questions.map((q) => q.rank ?? 0));
  return worst > end ? worst : null;
}
