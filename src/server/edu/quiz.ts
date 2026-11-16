import type { TriviaQuestion } from '@/edu/types';

import { EduError, arr, cached, num, obj, op, plain, request, spaced } from './core';

/**
 * Open Trivia Database: general-knowledge questions written by its community (CC BY-SA 4.0). No key.
 * These are trivia, NOT examination questions: nothing here is ever labelled GCE, BAC, BEPC, HND or BTS.
 */

export const TRIVIA_TOPICS = { general: 9, science: 17, maths: 19, history: 23, geography: 22, computers: 18 } as const;
export type TriviaTopic = keyof typeof TRIVIA_TOPICS;
const LEVELS = ['any', 'easy', 'medium', 'hard'] as const;
const KINDS = ['any', 'multiple', 'boolean'] as const;

const decode = (v: unknown, max: number) => {
  if (typeof v !== 'string') return '';
  try {
    return plain(decodeURIComponent(v), max);
  } catch {
    return plain(v, max);
  }
};

/** Stable id from the question text, so the app can tell which questions a student has already seen. */
const idOf = (text: string) => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/** `order` gives each question's option order; injected so tests are repeatable. */
export function shapeTrivia(raw: unknown, random: () => number = Math.random): TriviaQuestion[] {
  return arr(obj(raw).results)
    .map((r): TriviaQuestion | null => {
      const item = obj(r);
      const question = decode(item.question, 400);
      const correct = decode(item.correct_answer, 160);
      const wrong = arr(item.incorrect_answers).map((a) => decode(a, 160)).filter(Boolean);
      const kind = item.type === 'boolean' ? 'boolean' : 'multiple';
      const difficulty = item.difficulty === 'easy' || item.difficulty === 'hard' ? item.difficulty : 'medium';
      if (!question || !correct || !wrong.length || wrong.includes(correct)) return null;
      let options: string[];
      if (kind === 'boolean') options = ['True', 'False'];
      else {
        options = [correct, ...wrong.slice(0, 3)];
        for (let i = options.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [options[i], options[j]] = [options[j], options[i]];
        }
      }
      const answer = options.indexOf(correct);
      if (answer < 0) return null;
      return { id: idOf(question), question, options, answer, category: decode(item.category, 60), difficulty, kind };
    })
    .filter((q): q is TriviaQuestion => !!q);
}

const pick = <T>(pool: T[], count: number, random: () => number): T[] => {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
};

/** Open Trivia asks for no more than one request every five seconds from one address. */
const paced = <T>(url: string) => spaced('openTrivia', 5200, () => request<T>(url, { provider: 'openTrivia', timeoutMs: 12000, retries: 1, backoffMs: 5200 }));

export const openTrivia = {
  quiz: op({
    // Never cached as a whole: each quiz is a fresh draw from a pool of questions that IS cached (to respect the pace above).
    ttl: 0,
    params: (q) => ({
      topic: q.oneOf('topic', Object.keys(TRIVIA_TOPICS) as TriviaTopic[], 'general'),
      level: q.oneOf('level', LEVELS, 'any'),
      kind: q.oneOf('kind', KINDS, 'any'),
      count: q.int('count', 5, 20, 10),
    }),
    run: async ({ topic, level, kind, count }) => {
      const pool = await cached('openTrivia', `openTrivia.pool|${topic}|${level}|${kind}`, 900, async () => {
        const base = `https://opentdb.com/api.php?category=${TRIVIA_TOPICS[topic]}${level === 'any' ? '' : `&difficulty=${level}`}${kind === 'any' ? '' : `&type=${kind}`}&encode=url3986`;
        // The source answers "not enough questions" (code 1) rather than giving what it has, so ask for fewer and fewer.
        for (const amount of [40, 20, 10, 5]) {
          const raw = obj(await paced(`${base}&amount=${amount}`));
          const code = num(raw.response_code);
          if (code === 0) return shapeTrivia(raw);
          if (code === 5) throw new EduError('rate_limited');
          if (code !== 1) throw new EduError('bad_response');
        }
        return [] as TriviaQuestion[];
      }, { shared: false });
      if (pool.length < 5) throw new EduError('not_found', 'There are not enough questions of that kind. Try another level or type.');
      return { questions: pick(pool, count, Math.random), poolSize: pool.length };
    },
  }),
};
