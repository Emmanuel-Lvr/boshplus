import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'node:child_process';

import { translate, type StringKey } from '@/i18n';
import { parseTrace, tracedPython } from '@/lib/code-trace';
import { didYouMean, explainError, stuckName } from '@/studytools/code/explain';
import { slowFrames } from '@/studytools/code/slow';

/** Slow motion and the plain words for errors. The programs really run, under this computer's own Python, when it has one. */

let python = true;
try {
  execFileSync('python3', ['-c', 'pass']);
} catch {
  python = false;
}
const real = python ? it : it.skip;

const en = (key: StringKey, vars?: Record<string, string | number>) => translate('en', key, vars);
const fr = (key: StringKey, vars?: Record<string, string | number>) => translate('fr', key, vars);
const run = (source: string, t = en) => {
  const out = execFileSync('python3', ['-c', tracedPython(source)]).toString().replace(/\n$/, '').split('\n');
  return slowFrames(source, parseTrace(out.map((text) => ({ stream: 'out' as const, text }))).steps, t);
};

describe('slow motion', () => {
  real('follows a loop line by line, with each value in its box', () => {
    const frames = run('total = 0\nfor i in range(1, 3):\n    total = total + i\nprint(total)\n');
    expect(frames.map((f) => f.line)).toEqual([1, 2, 3, 2, 3, 2, 4]);
    expect(frames.map((f) => f.say)).toEqual(['total starts at 0.', 'i takes the first value, 1.', 'total becomes 0 + 1. That is 1.', 'Back up to the loop. i is now 2.', 'total becomes 1 + 2. That is 3.', 'No values left, so the loop is over.', 'It prints 3.']);
    expect(frames[2].boxes).toEqual([{ name: 'total', value: '1', fresh: true }, { name: 'i', value: '1', fresh: false }]);
    expect(frames.at(-1)?.out).toEqual(['3']);
  });

  real('says which way an if goes', () => {
    const says = (mark: number) => run(`mark = ${mark}\nif mark >= 50:\n    print("Pass")\nelse:\n    print("Try again")\n`).map((f) => f.say);
    expect(says(60)).toContain('60 >= 50 is true, so we go in.');
    expect(says(42)).toContain('42 >= 50 is false, so we skip this part.');
  });

  real('goes into a function and comes back with its answer', () => {
    const says = run('def double(n):\n    return n * 2\n\nx = double(4)\nprint(x)\n').map((f) => f.say);
    expect(says).toContain('double gives back 8.');
    expect(says.at(-1)).toBe('It prints 8.');
  });

  real('keeps what is printed on one line together', () => {
    expect(run('for k in range(3):\n    print(k, end=" ")\n').at(-1)?.out.join('').trim()).toBe('0 1 2');
  });

  real('speaks French too', () => {
    expect(run('x = 2\nprint(x)\n', fr).map((f) => f.say)).toEqual(['x commence à 2.', 'Le programme affiche 2.']);
  });
});

describe('errors in plain words', () => {
  it('spots a slip in a name', () => {
    expect(didYouMean('totl', 'total = 5\nprint(totl)', 'python')).toBe('total');
    expect(didYouMean('pritn', 'pritn("a")', 'python')).toBe('print');
    expect(didYouMean('zebra', 'total = 5\nprint(zebra)', 'python')).toBeNull();
  });

  it('names the word to change, in both languages', () => {
    const error = { name: 'NameError', message: "name 'totl' is not defined", line: 2 };
    const a = explainError(error, 'python', 'total = 5\nprint(totl)', 'Python', 'en', en);
    const b = explainError(error, 'python', 'total = 5\nprint(totl)', 'Python', 'fr', fr);
    expect(a.word).toBe('totl');
    expect(a.text).toContain('total');
    expect(b.text).toContain('total');
    expect(b.text).not.toBe(a.text);
  });

  it('blames a name for an endless loop only when nothing in the loop changes it', () => {
    expect(stuckName('n = 1\nwhile n < 20:\n    print(n)\n', 'python')).toBe('n');
    expect(stuckName('n = 1\nwhile n < 20:\n    n = n + 1\n', 'python')).toBeNull();
    expect(stuckName('while True:\n    print(1)\n', 'python')).toBeNull();
    expect(stuckName('n = 1\nwhile n < 5:\n    if n == 3:\n        break\n', 'python')).toBeNull();
    expect(stuckName('let i = 0;\nwhile (i < 3) {\n  console.log(i);\n}', 'javascript')).toBe('i');
    expect(stuckName('let i = 0;\nwhile (i < 3) {\n  i++;\n}', 'javascript')).toBeNull();
  });
});
