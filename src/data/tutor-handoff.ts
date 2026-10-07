import type { QuizQuestion } from '@/data/quiz';
import { translate, type StringKey } from '@/i18n';
import type { Language } from '@/store/settings';

const LETTERS = 'ABCDEFGH';

/** "Question: ... A) ... B) ..." with the student's answer and the correct one, as plain text the tutor can read. */
export function describeQuestion(question: QuizQuestion, picked: number | undefined, language: Language): string {
  const t = (key: StringKey) => translate(language, key);
  const options = question.options.map((o, i) => `${LETTERS[i] ?? i + 1}) ${o}`).join('\n');
  const lines = [`${t('handoff.question')}: ${question.prompt}`, options];
  if (picked !== undefined && question.options[picked] !== undefined) lines.push(`${t('handoff.myAnswer')}: ${LETTERS[picked] ?? picked + 1}) ${question.options[picked]}`);
  lines.push(`${t('handoff.correctAnswer')}: ${LETTERS[question.correct] ?? question.correct + 1}) ${question.options[question.correct]}`);
  return lines.join('\n');
}

/** Asks the tutor to explain one wrong answer. */
export function explainMistakePrompt(question: QuizQuestion, picked: number | undefined, language: Language): string {
  return `${translate(language, 'handoff.explainMistake')}\n\n${describeQuestion(question, picked, language)}`;
}

/** Asks the tutor to find what a handful of the student's repeated mistakes have in common, then coach them. */
export function weakSpotsPrompt(items: { question: QuizQuestion; picked: number }[], subjectName: string | null, language: Language, limit = 4): string {
  const list = items
    .slice(0, limit)
    .map((it, i) => `${i + 1}.\n${describeQuestion(it.question, it.picked, language)}`)
    .join('\n\n');
  return `${translate(language, 'handoff.weakSpots', { subject: subjectName ?? '' }).replace(/\s+/g, ' ').replace(' .', '.')}\n\n${list}`;
}

/** Asks the tutor to go through the questions the student missed in one past paper. */
export function paperReviewPrompt(
  wrong: { question: QuizQuestion; picked: number | undefined }[],
  info: { subject: string; year: string | number; score: string },
  language: Language,
  limit = 5,
): string {
  const list = wrong
    .slice(0, limit)
    .map((w, i) => `${i + 1}.\n${describeQuestion(w.question, w.picked, language)}`)
    .join('\n\n');
  return `${translate(language, 'handoff.paperReview', { subject: info.subject, year: info.year, score: info.score })}\n\n${list}`;
}

/** Asks the tutor for one more worked example of the lesson the student is on. */
export function lessonHelpPrompt(lesson: string, subject: string, language: Language): string {
  return translate(language, 'handoff.lessonHelp', { lesson, subject });
}

/** Asks the tutor for a short preview of the lesson the student is about to start. */
export function lessonPreviewPrompt(lesson: string, subject: string, language: Language): string {
  return translate(language, 'handoff.lessonPreview', { lesson, subject });
}

/** Asks the tutor to go through the questions the student missed in an AI practice set. */
export function practiceReviewPrompt(
  wrong: { question: QuizQuestion; picked: number | undefined }[],
  info: { topic: string; subject: string; score: string },
  language: Language,
  limit = 5,
): string {
  const list = wrong
    .slice(0, limit)
    .map((w, i) => `${i + 1}.\n${describeQuestion(w.question, w.picked, language)}`)
    .join('\n\n');
  return `${translate(language, 'practice.reviewPrompt', info)}\n\n${list}`;
}
