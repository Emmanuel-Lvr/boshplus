import { courseLessons, hashString, type Course, type Lesson } from '@/content';
import type { BankQuestion } from '@/questions/bank';

/**
 * Revision cards are made from the lessons the student has finished: their definitions, formulae, key ideas and worked examples.
 * Nothing is written by AI and nothing needs the internet, so revision works offline and every card is exactly what the lesson said.
 */

export type CardKind = 'definition' | 'formula' | 'idea' | 'example' | 'question';

export interface Card {
  /** Stable: made from the lesson id and the card's own words, so editing a lesson makes a new card instead of corrupting an old one. */
  id: string;
  lessonId: string;
  lessonTitle: string;
  kind: CardKind;
  /** The prompt, with `**bold**` markup. */
  front: string;
  /** The answer: one line per row, with `**bold**` markup. */
  back: string;
  /** Set on an AI-written question: where it is saved, and the question itself (four options, one right). */
  ai?: { bankKey: string; question: BankQuestion };
}

export const KIND_LABEL: Record<CardKind, string> = { definition: 'Definition', formula: 'Formula', idea: 'Key idea', example: 'Worked example', question: 'AI question' };
export const KIND_ICON: Record<CardKind, string> = { definition: 'menu_book', formula: 'functions', idea: 'lightbulb', example: 'edit_note', question: 'auto_awesome' };

const idFor = (lesson: Lesson, kind: CardKind, front: string, back: string) => `${lesson.id}:${kind}:${(hashString(`${front}\n${back}`) >>> 0).toString(36)}`;

/** The cards one lesson gives: one per definition, formula box, key idea and worked example. Quick checks are left to the quizzes. */
export function cardsForLesson(lesson: Lesson): Card[] {
  const cards: Card[] = [];
  const add = (kind: CardKind, front: string, back: string) => {
    if (!front.trim() || !back.trim()) return;
    cards.push({ id: idFor(lesson, kind, front, back), lessonId: lesson.id, lessonTitle: lesson.title, kind, front: front.trim(), back: back.trim() });
  };
  for (const block of lesson.blocks) {
    if (block.type === 'definition') add('definition', `What does “${block.term}” mean?`, block.text);
    else if (block.type === 'formula') add('formula', block.title, block.lines.join('\n'));
    else if (block.type === 'takeaway') add('idea', `What is the key idea of “${lesson.title}”?`, block.text);
    else if (block.type === 'example') add('example', block.question, [...block.steps.map((s, i) => `${i + 1}. ${s}`), `Answer: ${block.answer}`].join('\n'));
  }
  // The same words twice in one lesson make one card.
  return cards.filter((c, i) => cards.findIndex((d) => d.id === c.id) === i);
}

/** Every card of the lessons the student has finished, in course order (so new cards arrive in the order they were learned). */
export function cardsForCourse(course: Course, doneLessonIds: readonly string[]): Card[] {
  const done = new Set(doneLessonIds);
  return courseLessons(course)
    .filter((l) => done.has(l.id))
    .flatMap(cardsForLesson);
}
