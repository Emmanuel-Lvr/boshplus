/**
 * Turns a generated lesson into the app's own lesson format (content/types.ts), so an approved lesson is bundled with the
 * app and shown, read aloud, searched, quizzed and revised exactly like the hand-written ones, offline too.
 *
 * Shared by the server (the lesson list phones download, server/lessons/publish.ts), the app (the Lesson Studio's preview of
 * a draft) and scripts/knowledge/export-lessons.mjs, which runs this file directly with Node: so only type imports here.
 */

import type { QuizQuestion } from '../data/quiz';
import type { GeneratedLesson, GenBlock } from '../server/lessons/engine';

import type { Lesson, LessonBlock } from './types';

const WORDS = {
  en: { objectives: 'By the end of this lesson you can', prerequisites: 'Before you start', applications: 'Where it is used', summary: 'Summary', keyPoints: 'Key points', revision: 'Revision questions', exercises: 'Practice', answer: 'Answer', exercise: 'Exercise', bosh: 'BoshPlus explanation', shareAlike: 'This lesson is adapted by BoshPlus from the sources above and is shared under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).' },
  fr: { objectives: 'À la fin de cette leçon, tu sauras', prerequisites: 'Avant de commencer', applications: 'À quoi ça sert', summary: 'Résumé', keyPoints: 'Points clés', revision: 'Questions de révision', exercises: 'Exercices', answer: 'Réponse', exercise: 'Exercice', bosh: 'Explication BoshPlus', shareAlike: 'Cette leçon est adaptée par BoshPlus des sources ci-dessus et partagée sous licence CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).' },
} as const;

/** "[1][3]" after a sourced statement, so the student can see which source it rests on. */
const marks = (cite: number[]) => (cite.length ? ` ${cite.map((n) => `[${n}]`).join('')}` : '');

function block(b: GenBlock): LessonBlock | null {
  switch (b.type) {
    case 'text':
      return { type: 'text', text: b.text + marks(b.cite) };
    case 'definition':
      return { type: 'definition', term: b.term, text: b.text + marks(b.cite) };
    case 'formula':
      return { type: 'formula', title: b.title + marks(b.cite), lines: b.lines };
    case 'example':
      return { type: 'example', title: b.title, question: b.question, steps: b.steps, answer: b.answer };
    case 'table':
      return { type: 'table', title: b.title + marks(b.cite), columns: b.columns, rows: b.rows };
    case 'diagram':
      return b.svg ? { type: 'diagram', title: b.title, svg: b.svg } : null;
    case 'figure':
      return { type: 'figure', caption: b.caption, uri: b.url, width: b.width, height: b.height, credit: b.credit };
    case 'check':
      return { type: 'check', prompt: b.prompt, options: b.options, correct: b.correct, right: b.right, wrong: b.wrong };
  }
}

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

/** The app lesson. `id` must be stable across exports (the student's progress is kept by lesson id). */
export function toAppLesson(g: GeneratedLesson, id: string): Lesson {
  const w = WORDS[g.lang];
  const blocks: LessonBlock[] = [];
  if (g.introduction) blocks.push({ type: 'text', text: g.introduction });
  if (g.objectives.length) blocks.push({ type: 'list', title: w.objectives, items: g.objectives });
  if (g.prerequisites.length) blocks.push({ type: 'list', title: w.prerequisites, items: g.prerequisites });
  for (const s of g.sections) {
    blocks.push({ type: 'heading', text: s.heading });
    for (const b of s.blocks) {
      const out = block(b);
      if (out) blocks.push(out);
    }
  }
  if (g.applications.length) blocks.push({ type: 'list', title: w.applications, items: g.applications });
  if (g.summary) blocks.push({ type: 'heading', text: w.summary }, { type: 'text', text: g.summary });
  if (g.keyPoints.length) blocks.push({ type: 'takeaway', text: g.keyPoints[0] }, ...(g.keyPoints.length > 1 ? [{ type: 'list' as const, title: w.keyPoints, items: g.keyPoints }] : []));
  if (g.revisionQuestions.length) {
    blocks.push({ type: 'heading', text: w.revision });
    for (const q of g.revisionQuestions) blocks.push({ type: 'example', title: q.question.slice(0, 80), question: q.question, steps: [], answer: q.answer + marks(q.cite) });
  }
  if (g.exercises.length) {
    blocks.push({ type: 'heading', text: w.exercises });
    g.exercises.forEach((e, i) => blocks.push({ type: 'example', title: `${w.exercise} ${i + 1}`, question: e.question, steps: e.steps, answer: e.answer }));
  }
  if (g.references.length) {
    const items = g.references.map((r) => `[${r.n}] ${r.attribution}${r.revision ? ` (rev. ${r.revision})` : ''}${r.url ? `, ${r.url}` : ''}`);
    // Share-alike: a lesson adapted from CC BY-SA text is itself shared under that licence, and must say so.
    if (g.references.some((r) => /BY-SA/.test(r.licence))) items.push(w.shareAlike);
    blocks.push({ type: 'sources', items });
  }

  // The lesson's own check questions double as the quiz's offline backup (the quiz normally writes fresh questions).
  const questions: QuizQuestion[] = [];
  for (const s of g.sections)
    for (const b of s.blocks)
      if (b.type === 'check') questions.push({ id: `${id}-q${questions.length + 1}`, prompt: b.prompt, options: b.options, correct: b.correct, explanation: [{ text: b.right }], xp: 10, topic: g.topic });

  return { id, title: g.title, minutes: g.minutes, xp: 20, blocks, questions };
}
