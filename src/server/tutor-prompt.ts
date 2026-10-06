import { sanitizeSubjects } from '@/academic/subjects';
import { buildTutorContext } from '@/academic/tutor-context';
import { isAcademicPath, type AcademicProfile } from '@/academic/types';

import { officialSyllabusFor } from './syllabus';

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
- Write maths in plain Unicode text (x², √, π, ≤, a/b). Never use LaTeX or dollar signs: the app cannot render them.
- Use simple formatting only: short bullet lists, **bold** for key terms, and fenced code blocks for code or SQL.
- If the student asks for another language (French or Pidgin English, for example), switch to it.
- Stay on studying. Politely steer unrelated requests back to the student's subjects.
- If you are not sure about a fact or a syllabus detail, say so instead of guessing.`;

/** The system prompt for one student: persona plus their academic context. */
export function systemPromptFor(profile: AcademicProfile): string {
  const syllabus = officialSyllabusFor(profile);
  const lock = syllabus
    ? `\n\nOFFICIAL SYLLABUS. Teach, explain, quiz and set practice questions from the course units and topics below. If the student asks about something that is not in their official programme, say so kindly and steer back to it.\n${syllabus}`
    : '';
  return `${PERSONA}\n\n${buildTutorContext(profile)}${lock}`;
}
