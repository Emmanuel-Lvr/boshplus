export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  /** Index into `options`. */
  correct: number;
  /** Plain string segments; `code` segments render in monospace, `bold` segments in bold. */
  explanation: { text: string; style?: 'bold' | 'code' }[];
  xp: number;
  /** Short nudge shown in Professor Ollie's box and by the Hint button. */
  tip?: string;
  /** The syllabus topic, for a question of a paper written on the server (results by topic). */
  topic?: string;
}

/** Defaults for the quiz chrome; each mode overrides the title and label. */
export const quizSession = {
  title: 'Quiz',
  subjectLabel: '',
  startNumber: 1,
  total: 0,
  runningXp: 0,
  tutor: { quote: '"Take your time. Read each option before you choose."' },
};
