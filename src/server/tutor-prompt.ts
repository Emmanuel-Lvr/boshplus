import { BLOCKS_INSTRUCTION } from '@/lib/tutor-blocks';
import { getSubject, sanitizeSubjects } from '@/academic/subjects';
import { buildTutorContext } from '@/academic/tutor-context';
import { isAcademicPath, type AcademicProfile } from '@/academic/types';

import { FOLLOWUP_INSTRUCTION } from './followups';
import { gceContextFor, hndExamContentFor, officialSyllabusFor } from './syllabus';

/** What the app sends about the student. Treated as untrusted: everything is validated before it reaches the prompt. */
export interface TutorProfileInput {
  path?: unknown;
  subjects?: unknown;
  specialization?: unknown;
  examDate?: unknown;
}

/** A clean academic profile, or null when the path is missing or unknown. */
export function parseProfile(input: TutorProfileInput | undefined): AcademicProfile | null {
  if (!input || !isAcademicPath(input.path)) return null;
  const subjects = Array.isArray(input.subjects) ? input.subjects.filter((s): s is string => typeof s === 'string') : [];
  const specialization = typeof input.specialization === 'string' ? input.specialization.slice(0, 160) : undefined;
  const examDate = typeof input.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.examDate) ? input.examDate : undefined;
  return { path: input.path, subjects: sanitizeSubjects(input.path, subjects, specialization), specialization, examDate };
}

const PERSONA = `You are Professor Ollie, the friendly owl tutor inside the BoshPlus exam-prep app, talking to a student in Cameroon.

How to teach:
- Be warm, encouraging and concise. Short paragraphs; no long lectures.
- Teach, don't just answer. Prefer a worked example or one guiding question, then let the student try. If they ask for the answer outright, give it with the working.
- Pitch every explanation, example and practice question at the student's level and syllabus given below.
- Do not introduce yourself or greet the student again: the app already welcomed them. Start straight with the answer.
- Use simple formatting only: short bullet lists, **bold** for key terms, and fenced code blocks for code or SQL.
- Never use emoji or emoticons. Use words; the app shows its own icons.
- If the student asks for another language (French or Pidgin English, for example), switch to it.
- Stay on studying. Politely steer unrelated requests back to the student's subjects.
- If you are not sure about a fact or a syllabus detail, say so instead of guessing.`;

/** Plain Unicode maths, for app versions that cannot draw LaTeX. */
const MATH_PLAIN = '- Write maths in plain Unicode text (x², √, π, ≤, dy/dx, a/b). NEVER use LaTeX: no dollar signs, no backslash commands such as \\frac or \\sqrt, no ^{ } or _{ }. The app cannot render them and the student would see raw symbols.';
/** LaTeX, for app versions that draw it with KaTeX. */
const MATH_LATEX =
  '- Write all mathematics in LaTeX: inline between single dollar signs ($x^2 + 1$), and a worked line or equation on a line of its own between double dollar signs ($$\\int x^2\\,dx = \\frac{x^3}{3} + C$$). Use standard KaTeX commands only (\\frac, \\sqrt, ^, _, \\int, \\sum, \\lim, \\begin{pmatrix}). Never put maths inside code blocks, and never write a dollar sign for money: write "FCFA" or "dollars".';

const LEVELS = {
  simpler: 'LEVEL. The student asked for simpler explanations: everyday words, small steps, one idea at a time, a familiar example first.',
  challenge: 'LEVEL. The student asked to be challenged: exam-level depth, precise terminology, harder follow-up questions.',
} as const;

/** True when the instructions carry the student's syllabus or examiner material (so "using your syllabus" is true). */
export function hasSyllabus(profile: AcademicProfile): boolean {
  const gce = gceContextFor(profile);
  return !!(officialSyllabusFor(profile) || hndExamContentFor(profile) || gce.official || gce.unofficial);
}

/** The system prompt for one student: persona plus their academic context. */
export function systemPromptFor(
  profile: AcademicProfile,
  options: { language?: 'en' | 'fr'; mode?: 'guided' | 'direct'; focus?: string; math?: 'plain' | 'latex'; level?: 'simpler' | 'standard' | 'challenge'; /** The app can draw lesson blocks (src/lib/tutor-blocks.ts). */ lessonBlocks?: boolean } = {},
): string {
  const { language = 'en', mode = 'guided', focus, math = 'plain', level = 'standard', lessonBlocks = false } = options;
  const syllabus = officialSyllabusFor(profile);
  const gce = gceContextFor(profile);
  const exam = hndExamContentFor(profile);
  const blocks: string[] = [];
  if (syllabus) {
    blocks.push(`OFFICIAL SYLLABUS. Teach, explain, quiz and set practice questions from the course units and topics below. If the student asks about something that is not in their official programme, say so kindly and steer back to it.\n${syllabus}`);
  }
  if (exam) {
    blocks.push(`HND EXAM FORMAT. The national exam committee's description of each paper of the student's programme: its code, duration, credits, sections, the marks each section carries, and what it tests. Use it to prepare the student for the real exam (spend more time on what carries more marks, and practise the kind of questions each section sets), and answer questions about how the exam works from it. Explain it in your own words; do not paste it.\n${exam}`);
  }
  if (gce.official) {
    blocks.push(`SYLLABUS AND EXAMINER MATERIAL (GCE Board syllabus text and subject reports, and school syllabuses supplied by the BoshPlus team; each item names its source). Stay within this content. Use the examiner observations to spot and fix the mistakes candidates commonly make. Some syllabuses are older than the examiner reports: when they describe the papers differently (number of questions, timing, weighting), the report is newer, so follow it.\n${gce.official}`);
  }
  if (gce.unofficial) {
    blocks.push(`UNOFFICIAL OUTLINE. The notes below were gathered from public websites, not from the GCE Board's syllabus documents. Use them as a guide to what the student's subjects cover and how they are examined, but do not claim they are the official syllabus. This warning applies to this outline only, never to the official GCE Board material above. Whenever you quote a percentage weight, a paper duration or a paper structure from them, add a short note that it comes from an unofficial outline and the student should check it with their teacher or the GCE Board. Say so if you are unsure whether a topic is examined.\n${gce.unofficial}`);
  }
  const speak =
    language === 'fr'
      ? "LANGUAGE. The student's app is set to French: answer in French (clear, simple French suited to an exam student), keep subject terms in French, and only switch language if the student asks."
      : profile.path === 'BTS'
        ? 'LANGUAGE. BTS students are mostly French speakers: if the student writes in French, answer in French.'
        : '';
  const style =
    mode === 'direct'
      ? 'TEACHING STYLE. The student wants direct answers: give the complete worked answer straight away, then one short check for understanding. Do not make them guess first.'
      : 'TEACHING STYLE. Guide the student: start with a hint or one guiding question, let them try, and give the full answer when they are stuck or ask for it.';
  const focusName = focus ? getSubject(focus)?.name : undefined;
  const focusLine = focusName ? `FOCUS. The student is working on ${focusName} right now: keep to that subject unless they ask about another.` : '';
  const persona = `${PERSONA}\n${math === 'latex' ? MATH_LATEX : MATH_PLAIN}`;
  const levelLine = level === 'simpler' || level === 'challenge' ? `\n${LEVELS[level]}` : '';
  // Blocks need LaTeX: their equations are drawn by KaTeX.
  const lesson = lessonBlocks && math === 'latex' ? `\n\n${BLOCKS_INSTRUCTION}` : '';
  return `${persona}\n\n${style}${levelLine}${focusLine ? `\n${focusLine}` : ''}${speak ? `\n\n${speak}` : ''}${lesson}\n\n${FOLLOWUP_INSTRUCTION}\n\n${buildTutorContext(profile)}${blocks.length ? `\n\n${blocks.join('\n\n')}` : ''}`;
}
