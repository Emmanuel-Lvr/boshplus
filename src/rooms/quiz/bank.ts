// Not the '@/academic' barrel: it re-exports the colour theme (react-native), and the server reads this module too.
import { getSubject, getSubjectsForAcademicPath } from '@/academic/subjects';
import { courseLessons, getCourses, hashString, mulberry32 } from '@/content';
import type { QuizQuestion } from '@/data/quiz';

import type { Difficulty, RoomLevel } from './rules';

/**
 * The official BoshPlus questions a room can be played with: the lesson questions of our own courses. A room's topic is a
 * unit of the course, and a question's difficulty is where its unit sits in the course (the first third of the units is
 * easy, the middle medium, the last third hard), since the questions carry no difficulty of their own. Used by the create
 * screen (which topics exist) and by the server (which questions to ask).
 */

export interface BankQuestion extends QuizQuestion {
  topic: string;
  difficulty: Exclude<Difficulty, 'mixed'>;
}

const tier = (i: number, n: number): BankQuestion['difficulty'] => (n <= 1 ? 'medium' : i < n / 3 ? 'easy' : i < (2 * n) / 3 ? 'medium' : 'hard');

/** Every official question of one subject, tagged with its topic and difficulty. */
export function subjectQuestions(level: RoomLevel, subject: string): BankQuestion[] {
  return getCourses(level)
    .filter((c) => c.subjectId === subject)
    .flatMap((course) => {
      const units = course.units.filter((u) => u.lessons.some((l) => l.questions.length > 0));
      return units.flatMap((unit, i) => courseLessons({ ...course, units: [unit] }).flatMap((l) => l.questions.map((q) => ({ ...q, topic: unit.title, difficulty: tier(i, units.length) }))));
    });
}

/** The topics (course units) of a subject that have official questions, in course order. */
export function roomTopics(level: RoomLevel, subject: string): string[] {
  return [...new Set(subjectQuestions(level, subject).map((q) => q.topic))];
}

/** Subjects of a level, each with whether official questions exist for it (otherwise only AI or custom questions). */
export function roomSubjects(level: RoomLevel): { id: string; name: string; official: boolean }[] {
  const withQuestions = new Set(getCourses(level).filter((c) => courseLessons(c).some((l) => l.questions.length > 0)).map((c) => c.subjectId));
  return getSubjectsForAcademicPath(level).map((s) => ({ id: s.id, name: s.name, official: withQuestions.has(s.id) }));
}

export const subjectName = (id: string): string => getSubject(id)?.name ?? id;

export interface Picked {
  questions: BankQuestion[];
  /** Some questions had to come from another topic or difficulty, because there were not enough. */
  relaxed: boolean;
}

/**
 * `count` questions for a room, shuffled by `seed`: from the topic and difficulty asked for first, then (only if that is not
 * enough) the same topic at any difficulty, then the subject at that difficulty, then anything in the subject. `avoid` lists
 * question ids or prompts to skip when possible (a "new questions" rematch).
 */
export function pickOfficial(opts: { level: RoomLevel; subject: string; topic: string | null; difficulty: Difficulty; count: number; seed: string; avoid?: readonly string[] }): Picked {
  const all = subjectQuestions(opts.level, opts.subject);
  const rand = mulberry32(hashString(opts.seed));
  const shuffled = all.map((q) => ({ q, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.q);
  const avoid = new Set(opts.avoid ?? []);
  const avoided = (q: BankQuestion) => avoid.has(q.id) || avoid.has(q.prompt);
  const fresh = shuffled.filter((q) => !avoided(q));
  const pool = fresh.length >= opts.count ? fresh : [...fresh, ...shuffled.filter(avoided)];
  const anyDifficulty = opts.difficulty === 'mixed';
  const tiers: ((q: BankQuestion) => boolean)[] = [
    (q) => (!opts.topic || q.topic === opts.topic) && (anyDifficulty || q.difficulty === opts.difficulty),
    (q) => !opts.topic || q.topic === opts.topic,
    (q) => anyDifficulty || q.difficulty === opts.difficulty,
    () => true,
  ];
  const chosen: BankQuestion[] = [];
  let relaxed = false;
  for (const [i, keep] of tiers.entries()) {
    for (const q of pool) {
      if (chosen.length >= opts.count) break;
      if (keep(q) && !chosen.includes(q)) {
        chosen.push(q);
        if (i > 0) relaxed = true;
      }
    }
  }
  return { questions: chosen, relaxed };
}

/** One step harder, for a "harder" rematch. */
export const harder = (d: Difficulty): Difficulty => (d === 'easy' ? 'medium' : d === 'medium' || d === 'mixed' ? 'hard' : 'hard');
