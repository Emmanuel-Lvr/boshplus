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
  | { type: 'check'; prompt: Rich; options: string[]; correct: number; right: string; wrong: string }
  /** A section heading inside a long lesson. */
  | { type: 'heading'; text: string }
  /** A short list (objectives, key points, applications). */
  | { type: 'list'; title: string; items: Rich[] }
  | { type: 'table'; title: string; columns: string[]; rows: string[][] }
  /** A diagram BoshPlus drew (server/diagrams): a self-contained SVG with escaped text, bundled so it works offline. */
  | { type: 'diagram'; title: string; svg: string }
  /** An openly licensed picture, always with its credit line (author, licence, source). */
  | { type: 'figure'; caption: string; uri: string; width: number; height: number; credit: string }
  /** Where the lesson's facts come from, one credit line each. */
  | { type: 'sources'; items: string[] };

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
  /**
   * A lesson approved after this app was built whose text is not on the phone yet (src/lessons/downloads.ts): only its
   * title, time and XP are known, and opening it fetches the rest.
   */
  remote?: boolean;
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
  /** An HND/BTS programme's course (downloaded): only students of this specialty get it. */
  specialty?: string;
}
