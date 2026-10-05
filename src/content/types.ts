import type { PathTheme } from '@/components/game/PathNode';
import type { PathScoped } from '@/academic';
import type { QuizQuestion } from '@/data/quiz';

/**
 * Plain text with `**bold**` emphasis. Maths is written with Unicode (x², √, π, ∫, θ) so it
 * renders with no maths engine and works offline.
 */
export type Rich = string;

export type LessonBlock =
  | { type: 'text'; text: Rich }
  | { type: 'definition'; term: string; text: Rich }
  /** Boxed rules or formulae, one per line. */
  | { type: 'formula'; title: string; lines: string[] }
  /** A worked example: each step is one line of working. */
  | { type: 'example'; title: string; question: Rich; steps: string[]; answer: string }
  | { type: 'takeaway'; text: Rich }
  /** One quick multiple-choice question inside the lesson. */
  | { type: 'check'; prompt: Rich; options: string[]; correct: number; right: string; wrong: string };

export interface Lesson {
  id: string;
  title: string;
  /** Reading time. */
  minutes: number;
  /** Paid out the first time the lesson is completed. */
  xp: number;
  blocks: LessonBlock[];
  /** Practice questions tagged to this lesson; the lesson quiz asks all of them. */
  questions: QuizQuestion[];
}

export interface Unit {
  id: string;
  title: string;
  /** Short name for chips and milestone tags. */
  short: string;
  blurb: string;
  lessons: Lesson[];
}

export interface Course extends PathScoped {
  id: string;
  /** Subject id from the subject catalogue (same academic path as the course). */
  subjectId: string;
  subject: string;
  /** For example "GCE Advanced Level". */
  level: string;
  levelTag: string;
  /** Material Symbols name. */
  icon: string;
  theme: PathTheme;
  units: Unit[];
}
