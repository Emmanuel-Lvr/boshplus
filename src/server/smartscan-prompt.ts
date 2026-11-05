import type { ScanMeta, ScanPaper, ScanQuestion } from './smartscan';

/**
 * What Professor Ollie is told when a student works on one SmartScan question. He gets that question exactly as printed
 * (its parts, marks, section and the paper it is from) and nothing else, and is told to stay on it: no other context,
 * no invented figures or data. A diagram he cannot see is named, so he says so instead of describing it.
 */

export const ASK_MODES = ['explain', 'solve', 'hint', 'breakdown', 'similar', 'check', 'ask'] as const;
export type AskMode = (typeof ASK_MODES)[number];
export const isAskMode = (v: unknown): v is AskMode => typeof v === 'string' && (ASK_MODES as readonly string[]).includes(v);

const LEVELS: Record<string, string> = { GCE_OL: 'GCE Ordinary Level', GCE_AL: 'GCE Advanced Level', HND: 'HND', BTS: 'BTS' };

/** The question as one block of text, numbered like the paper. */
export function questionBlock(q: ScanQuestion): string {
  const head = [q.section ? `Section ${q.section}` : null, q.number ? `Question ${q.number}` : 'Question', q.marks !== null ? `(${q.marks} marks)` : null].filter(Boolean).join(', ');
  const parts = q.parts.map((p) => `(${p.label}) ${p.text}${p.marks !== null ? ` [${p.marks} marks]` : ''}`);
  const figures = q.assets.map((a) => `[${a.kind === 'table' ? 'Table' : 'Figure'} on page ${a.page}${a.caption ? `: ${a.caption}` : ''} - you cannot see it]`);
  return [head, q.text, ...parts, ...figures].join('\n');
}

const TASKS: Record<AskMode, (step: number) => string> = {
  explain: () => 'Explain what the question is asking and which ideas it tests, in plain words. Do not solve it.',
  solve: () => 'Give a full worked solution, part by part, the way an examiner would expect it, with the key steps and the final answers. Say where marks are usually earned.',
  hint: (step) =>
    [
      'Give ONE short hint (two or three sentences) that points the student towards the first step. Do not give the answer or later steps.',
      'Give a second, more specific hint (two or three sentences) for the next step. Still do not give the final answer.',
      'Give a last hint that leaves only the final calculation or sentence to the student. Do not state the final answer.',
    ][Math.min(Math.max(step, 1), 3) - 1],
  breakdown: () => 'Break the question into small numbered steps the student can follow, one line each, without doing the working for them.',
  similar: () => 'Write 3 new practice questions on the same skill, at the same level and in the same style, each with its marks. Number them 1 to 3. Do not give answers. They are new questions, not past-paper questions, so do not claim they come from any paper.',
  check: () => "The student's answer is below. Mark it fairly against the question: say what is right, what is missing or wrong, and how many of the marks it would likely earn (an estimate, not an official mark). Then give one tip to improve it.",
  ask: () => "Answer the student's message about this question.",
};

export function askSystemPrompt(question: ScanQuestion, paper: ScanPaper, meta: ScanMeta, mode: AskMode, options: { step?: number; language?: 'en' | 'fr' } = {}): string {
  const where = [paper.subject, LEVELS[paper.academicPath] ?? paper.academicPath, paper.year ? String(paper.year) : null, paper.paperNumber ? `Paper ${paper.paperNumber}` : null].filter(Boolean).join(', ');
  const section = question.section ? meta.sections?.find((s) => s.name === question.section)?.instructions : undefined;
  return [
    'You are Professor Ollie, the BoshPlus tutor, helping a Cameroonian student with ONE past-paper question.',
    `The question comes from: ${where}.`,
    section ? `The section's instructions say: ${section}` : null,
    'The question, exactly as printed:',
    '"""',
    questionBlock(question),
    '"""',
    'Rules:',
    '- Work only from this question. Do not bring in other questions, papers or facts about the exam that are not in it.',
    '- Never invent data, figures, tables or values that are not in the question. If something needed is in a figure you cannot see, say so and say what the student should read off it.',
    '- If the question looks incomplete or garbled (it was read from a scan), say so briefly and do your best with what is there.',
    '- Write maths with LaTeX between $...$ (for example $x^2 e^{-x}$). Keep it readable on a phone: short paragraphs.',
    options.language === 'fr' ? '- Reply in French.' : '- Reply in English.',
    `Task: ${TASKS[mode](options.step ?? 1)}`,
  ]
    .filter(Boolean)
    .join('\n');
}
