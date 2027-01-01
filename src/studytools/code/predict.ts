import type { Language } from '@/store/settings';

import { PREDICT_FR } from '../fr/code';
import { seeded, shuffled, type Random } from '../game/random';

import { CHALLENGES, type Challenge, type ChallengeLanguage } from './challenges';

/**
 * "What does it print?": read some code and say what it shows. Two kinds of question:
 * - written by hand (a short program, with its output checked by running it in the test suite);
 * - made from a challenge: its worked answer and one of its tests (`is_even(7)`), whose expected value was already checked
 *   by running the answer.
 * Options are the right answer and three wrong ones that a mistake would give.
 */

export interface PredictQuestion {
  id: string;
  language: ChallengeLanguage;
  prompt: string;
  /** The code to read. */
  code: string;
  /** SQL: the tables the query runs on. */
  data?: string;
  /** A line that runs before the question's call (an array to pass in), shown as code. */
  setup?: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  explanation: string;
  /** The letters a slice takes out of a word, drawn as boxes with the answer. */
  slice?: { word: string; from: number; to: number };
}

interface Authored {
  id: string;
  language: ChallengeLanguage;
  code: string;
  /** What it really prints. */
  output: string;
  /** Three results a typical mistake would give. */
  wrong: [string, string, string];
  explanation: string;
}

const CPP = (body: string) => `#include <iostream>\nusing namespace std;\n\nint main() {\n${body.replace(/^/gm, '    ')}\n    return 0;\n}\n`;

const AUTHORED: Authored[] = [
  { id: 'py-sum-loop', language: 'python', code: 'total = 0\nfor i in range(1, 4):\n    total = total + i\nprint(total)\n', output: '6', wrong: ['10', '3', '4'], explanation: 'range(1, 4) gives 1, 2, 3 (the end is left out). 1 + 2 + 3 = 6.' },
  { id: 'py-slice', language: 'python', code: 'word = "computer"\nprint(word[0:3])\n', output: 'com', wrong: ['comp', 'omp', 'mpu'], explanation: 'A slice [0:3] takes the letters at positions 0, 1 and 2, and stops before 3.' },
  { id: 'py-list-index', language: 'python', code: 'marks = [40, 55, 70]\nprint(marks[1] + len(marks))\n', output: '58', wrong: ['55', '95', '73'], explanation: 'marks[1] is the second item, 55 (counting starts at 0). len(marks) is 3. 55 + 3 = 58.' },
  { id: 'py-while', language: 'python', code: 'n = 1\nwhile n < 20:\n    n = n * 2\nprint(n)\n', output: '32', wrong: ['16', '20', '64'], explanation: 'n goes 1, 2, 4, 8, 16, 32. At 32 the test n < 20 is false, so the loop stops and 32 is printed.' },
  { id: 'py-elif', language: 'python', code: 'mark = 55\nif mark >= 70:\n    print("A")\nelif mark >= 50:\n    print("B")\nelse:\n    print("C")\n', output: 'B', wrong: ['A', 'C', 'Nothing is printed'], explanation: '55 is not 70 or more, so the first test fails. 55 is 50 or more, so "B" is printed and the rest is skipped.' },
  { id: 'py-end', language: 'python', code: 'for i in range(3):\n    print(i * 2, end=" ")\n', output: '0 2 4', wrong: ['2 4 6', '0 1 2', '0 2 4 6'], explanation: 'i is 0, 1, 2. Doubled they are 0, 2, 4, printed on one line because end=" " replaces the new line.' },
  { id: 'py-count', language: 'python', code: 'text = "Bosh Plus"\nprint(text.upper().count("S"))\n', output: '2', wrong: ['1', '3', '0'], explanation: 'upper() makes "BOSH PLUS", which has two S letters (BoSh and PluS).' },
  { id: 'py-default', language: 'python', code: 'def f(x, y=2):\n    return x ** y\nprint(f(3), f(2, 3))\n', output: '9 8', wrong: ['6 6', '9 6', '3 2'], explanation: 'f(3) uses the default y = 2, so 3 ** 2 = 9. f(2, 3) is 2 ** 3 = 8.' },
  { id: 'py-append', language: 'python', code: 'items = []\nfor n in range(1, 6):\n    if n % 2 == 1:\n        items.append(n * n)\nprint(items)\n', output: '[1, 9, 25]', wrong: ['[1, 4, 9, 16, 25]', '[1, 3, 5]', '[2, 4]'], explanation: 'Only the odd numbers 1, 3, 5 are kept, and each is squared: 1, 9, 25.' },

  { id: 'js-sum-loop', language: 'javascript', code: 'let total = 0;\nfor (let i = 1; i <= 3; i++) {\n  total += i;\n}\nconsole.log(total);\n', output: '6', wrong: ['10', '3', '4'], explanation: 'i is 1, 2 and 3 (the loop runs while i <= 3). 1 + 2 + 3 = 6.' },
  { id: 'js-slice', language: 'javascript', code: 'const s = "javascript";\nconsole.log(s.slice(0, 4));\n', output: 'java', wrong: ['javas', 'avas', 'script'], explanation: 'slice(0, 4) takes the letters at positions 0 to 3 and stops before 4.' },
  { id: 'js-sort', language: 'javascript', code: 'let a = [3, 1, 2];\na.sort();\nconsole.log(a.join("-"));\n', output: '1-2-3', wrong: ['3-1-2', '3-2-1', '1,2,3'], explanation: 'sort() puts the numbers in order: 1, 2, 3. join("-") puts a dash between them.' },
  { id: 'js-typeof', language: 'javascript', code: 'console.log(typeof "5" + 5);\n', output: 'string5', wrong: ['10', '55', 'number5'], explanation: 'typeof "5" is the text "string". Adding 5 to text joins them: "string5".' },
  { id: 'js-coerce', language: 'javascript', code: 'console.log("5" * 2, "5" + 2);\n', output: '10 52', wrong: ['52 10', '10 7', '7 52'], explanation: '* turns "5" into a number, so "5" * 2 is 10. + with text joins, so "5" + 2 is "52".' },
  { id: 'js-while', language: 'javascript', code: 'let n = 10;\nwhile (n > 3) {\n  n -= 4;\n}\nconsole.log(n);\n', output: '2', wrong: ['3', '6', '-2'], explanation: 'n goes 10, 6, 2. At 2 the test n > 3 is false, so 2 is printed.' },
  { id: 'js-object', language: 'javascript', code: 'const user = { name: "Amina", marks: [70, 80] };\nconsole.log(user.marks[1] - user.marks.length);\n', output: '78', wrong: ['10', '68', '80'], explanation: 'user.marks[1] is 80 (the second item) and user.marks.length is 2. 80 - 2 = 78.' },

  { id: 'cpp-compound', language: 'cpp', code: CPP('int x = 7;\nx += 3;\ncout << x * 2;'), output: '20', wrong: ['10', '17', '13'], explanation: 'x starts at 7, += 3 makes it 10, and 10 * 2 = 20.' },
  { id: 'cpp-squares', language: 'cpp', code: CPP('for (int i = 1; i <= 3; i++) {\n    cout << i * i << " ";\n}'), output: '1 4 9', wrong: ['1 2 3', '1 4 9 16', '2 4 6'], explanation: 'i is 1, 2, 3 and each is squared: 1, 4, 9.' },
  { id: 'cpp-divide', language: 'cpp', code: CPP('int a = 17;\ncout << a / 5 << " " << a % 5;'), output: '3 2', wrong: ['3.4 2', '3 3', '2 3'], explanation: 'With whole numbers, 17 / 5 is 3 (no decimals) and 17 % 5 is the remainder, 2.' },
  { id: 'cpp-char', language: 'cpp', code: CPP("char c = 'A';\nc = c + 2;\ncout << c;"), output: 'C', wrong: ['A', '67', 'B'], explanation: "Letters are stored as numbers, so 'A' + 2 is the letter two places on. A, B, C: 'C'." },
];

/** The text a program's last answer would be marked against: lines are compared as printed. */
const asOptions = (output: string, wrong: string[], rng: Random): { options: string[]; answer: number } => {
  const options = shuffled([output, ...wrong], rng);
  return { options, answer: options.indexOf(output) };
};

const SLICES: Record<string, PredictQuestion['slice']> = { 'py-slice': { word: 'computer', from: 0, to: 3 }, 'js-slice': { word: 'javascript', from: 0, to: 4 } };

export const AUTHORED_QUESTIONS: readonly PredictQuestion[] = AUTHORED.map((q) => ({
  id: q.id,
  language: q.language,
  prompt: 'What does this program print?',
  code: q.code,
  ...asOptions(q.output, q.wrong, seeded(`predict:${q.id}`)),
  explanation: q.explanation,
  ...(SLICES[q.id] ? { slice: SLICES[q.id] } : {}),
}));

/** The raw authored data (so a test can run each program for real). */
export const AUTHORED_SOURCE: readonly Authored[] = AUTHORED;

/* ------------------------------------------------------------------ from challenges */

const isNumber = (s: string) => /^-?\d+(\.\d+)?$/.test(s.trim());

/** Wrong answers a student's mistake would give for `expected`, most plausible first. Never `expected` itself. */
export function distractorsFor(expected: string, others: string[], language: ChallengeLanguage): string[] {
  const out: string[] = [];
  const add = (v: string) => {
    if (v !== expected && v !== '' && !out.includes(v)) out.push(v);
  };
  others.forEach(add);
  if (isNumber(expected)) {
    const n = Number(expected);
    add(String(n + 1));
    add(String(n - 1));
    add(String(n * 2));
    add(String(-n));
    add('0');
  } else if (expected === 'True' || expected === 'False') {
    add(expected === 'True' ? 'False' : 'True');
    add('None');
  } else if (expected === 'true' || expected === 'false') {
    add(expected === 'true' ? 'false' : 'true');
    add('undefined');
  } else if (expected === '1' || expected === '0') {
    add(expected === '1' ? '0' : '1');
  } else if (expected.length > 1) {
    add([...expected].reverse().join(''));
    add(expected.toUpperCase());
    add(expected.slice(1));
  }
  if (language === 'python') add('None');
  if (language === 'javascript') add('undefined');
  // A mistake can also stop the program, or print nothing at all.
  add('An error message');
  add('Nothing is printed');
  return out;
}

const printCall = (c: Challenge, expr: string): string => (c.language === 'python' ? `print(${expr})` : c.language === 'javascript' ? `console.log(${expr})` : `cout << (${expr})`);

/** Up to two questions for a challenge, from its worked answer and the tests whose results differ. */
export function deriveQuestions(c: Challenge): PredictQuestion[] {
  const out: PredictQuestion[] = [];
  if (c.language === 'sql') {
    const [first, second] = c.tests;
    if (!first || !second) return out;
    const rows = first.expected.split('\n');
    const wrong = [second.expected, rows.slice(0, -1).join('\n'), [...rows].reverse().join('\n')].filter((w, i, all) => w !== '' && w !== first.expected && all.indexOf(w) === i);
    for (const filler of ['NULL', rows[0] ?? '']) if (wrong.length < 3 && filler !== first.expected && !wrong.includes(filler)) wrong.push(filler);
    if (wrong.length < 3) return out;
    out.push({
      id: `${c.id}:sql`,
      language: 'sql',
      prompt: 'What does this query return for the data above?',
      code: c.solution,
      data: c.setup,
      ...asOptions(first.expected, wrong.slice(0, 3), seeded(`predict:${c.id}:sql`)),
      explanation: `The query returns these rows for this data: ${first.expected.split('\n').join(' ; ')}.`,
    });
    return out;
  }
  const withExpr = c.tests.filter((t) => t.expr !== undefined);
  const distinct: typeof withExpr = [];
  for (const t of withExpr) if (!distinct.some((d) => d.expected === t.expected)) distinct.push(t);
  for (const [i, t] of distinct.slice(0, 2).entries()) {
    const others = withExpr.filter((o) => o !== t).map((o) => o.expected);
    const wrong = distractorsFor(t.expected, others, c.language).slice(0, 3);
    if (wrong.length < 3) continue;
    out.push({
      id: `${c.id}:${i}`,
      language: c.language,
      prompt: `What does ${printCall(c, t.expr as string)} show?`,
      code: c.solution,
      setup: t.before,
      ...asOptions(t.expected, wrong, seeded(`predict:${c.id}:${i}`)),
      explanation: `${t.expr} works out to ${t.expected}: follow the code with those values.`,
    });
  }
  return out;
}

const OPTIONS_FR: Record<string, string> = { 'An error message': 'Un message d’erreur', 'Nothing is printed': 'Rien ne s’affiche' };

/** A question in the student's language. What the code prints is left exactly as it prints it. */
export function questionIn(q: PredictQuestion, lang: Language): PredictQuestion {
  if (lang !== 'fr') return q;
  const call = /^What does (.+) show\?$/.exec(q.prompt);
  const worked = /^(.+) works out to (.+): follow the code with those values\.$/s.exec(q.explanation);
  const rows = /^The query returns these rows for this data: (.+)$/s.exec(q.explanation);
  return {
    ...q,
    prompt: call ? `Que montre ${call[1]} ?` : q.language === 'sql' ? 'Que renvoie cette requête pour les données ci-dessus ?' : 'Qu’affiche ce programme ?',
    options: q.options.map((o) => OPTIONS_FR[o] ?? o),
    explanation: PREDICT_FR[q.id] ?? (worked ? `${worked[1]} donne ${worked[2]} : suis le code avec ces valeurs.` : rows ? `Pour ces données, la requête renvoie : ${rows[1]}` : q.explanation),
  };
}

/** Every question: the hand-written ones, then those made from each challenge. */
export function allQuestions(extra: readonly Challenge[] = []): PredictQuestion[] {
  return [...AUTHORED_QUESTIONS, ...[...CHALLENGES, ...extra].flatMap(deriveQuestions)];
}

/**
 * Five questions for a round, in this order of need: ones answered wrong that are not right yet, then ones never answered
 * right, then ones already right. `seed` makes a round repeatable (and different each time the student asks for another).
 */
export function pickRound(
  questions: readonly PredictQuestion[],
  language: ChallengeLanguage | 'all',
  answered: Record<string, number>,
  seed: string,
  size = 5,
  missed: Record<string, number> = {},
): PredictQuestion[] {
  const pool = questions.filter((q) => language === 'all' || q.language === language);
  const rng = seeded(`round:${seed}`);
  const review = shuffled(pool.filter((q) => missed[q.id] !== undefined), rng);
  // A round is never all review: at most three, so there is always something new in it too.
  const wanted = review.slice(0, Math.min(3, size));
  const fresh = shuffled(pool.filter((q) => missed[q.id] === undefined && answered[q.id] === undefined), rng);
  const done = shuffled(pool.filter((q) => missed[q.id] === undefined && answered[q.id] !== undefined), rng);
  return [...wanted, ...fresh, ...review.slice(wanted.length), ...done].slice(0, size);
}
