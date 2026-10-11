import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkChallenge, normalizeOutput, programFor, testLabel } from '@/studytools/code/challengeCheck';
import { CHALLENGES, challengesFor, getChallenge, nextChallenge, type Challenge } from '@/studytools/code/challenges';
import { useChallengeStore, MISSES_FOR_ANSWER } from '@/studytools/code/challengeStore';
import { applyAction, BADGES, emptyDay, ACTION_XP, DAILY_ACTION_XP_CAP, initialLabState, earnedBadges } from '@/studytools/game/lab';
import type { RunResult } from '@/studytools/code/runner';

const py = spawnSync('python3', ['--version']).status === 0;
const node = spawnSync('node', ['--version']).status === 0;

/** Runs a program for real, the way the app's runner does: it prints, it can read the answers from stdin. */
function runForReal(language: Challenge['language'], code: string, stdin: string): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'bosh-challenge-'));
  const started = Date.now();
  let r;
  if (language === 'python') {
    const file = join(dir, 'main.py');
    writeFileSync(file, code);
    r = spawnSync('python3', ['-I', file], { input: stdin, encoding: 'utf8', timeout: 10000 });
  } else {
    // prompt() reads the next line of stdin, like the app's runner.
    const file = join(dir, 'main.js');
    const lines = JSON.stringify(stdin.split('\n'));
    writeFileSync(file, `const __in = ${lines}; let __i = 0; globalThis.prompt = () => (__i < __in.length ? __in[__i++] : null);\n${code}`);
    r = spawnSync('node', [file], { encoding: 'utf8', timeout: 10000 });
  }
  const out = (r.stdout ?? '').replace(/\n$/, '');
  const ok = r.status === 0;
  const err = (r.stderr ?? '').trim().split('\n').slice(-1)[0] ?? '';
  const [name, ...rest] = err.split(': ');
  return {
    ok,
    lines: out === '' ? [] : out.split('\n').map((text) => ({ stream: 'out' as const, text })),
    ms: Date.now() - started,
    error: ok ? undefined : { name: name || 'Error', message: rest.join(': ') || err },
  };
}

describe('the challenge list', () => {
  it('has unique ids, a hint, a worked answer and tests for every challenge', () => {
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    for (const c of CHALLENGES) {
      expect(c.hint.length).toBeGreaterThan(10);
      expect(c.brief.length).toBeGreaterThan(10);
      expect(c.tests.length).toBeGreaterThanOrEqual(2);
      expect(c.solution.trim()).not.toBe(c.starter.trim());
      for (const t of c.tests) expect(typeof (t.expr ?? t.stdin)).toBe('string');
    }
  });

  it('offers both languages and every level, easiest first', () => {
    expect(new Set(CHALLENGES.map((c) => c.language))).toEqual(new Set(['python', 'javascript']));
    const levels = challengesFor('all').map((c) => c.level);
    expect(levels).toEqual([...levels].sort());
    expect(new Set(levels)).toEqual(new Set([1, 2, 3]));
    expect(challengesFor('python').every((c) => c.language === 'python')).toBe(true);
  });

  it('is large enough for every badge that counts solved challenges', () => {
    for (const b of BADGES.filter((x) => x.id === 'problem-solver' || x.id === 'code-champion')) expect(b.need).toBeLessThanOrEqual(CHALLENGES.length);
  });

  it('offers the next unsolved challenge of the same language, and nothing when all are solved', () => {
    const first = challengesFor('python')[0];
    const next = nextChallenge(first.id, {});
    expect(next?.language).toBe('python');
    expect(next?.id).not.toBe(first.id);
    const all = Object.fromEntries(CHALLENGES.map((c) => [c.id, 1]));
    expect(nextChallenge(first.id, all)).toBeUndefined();
    expect(nextChallenge('nope', {})).toBeUndefined();
    expect(getChallenge('nope')).toBeUndefined();
  });
});

describe('building and comparing a test run', () => {
  it('puts the test after the student code, as a print for Python and console.log for JavaScript', () => {
    const p = getChallenge('py-double')!;
    expect(programFor(p, p.tests[0], 'def double(n):\n    return n * 2\n\n')).toEqual({ code: 'def double(n):\n    return n * 2\nprint(double(4))\n', stdin: '' });
    const j = getChallenge('js-double')!;
    expect(programFor(j, j.tests[0], 'function double(n) { return n * 2; }').code).toContain('\nconsole.log(double(4))\n');
    const h = getChallenge('py-hello-name')!;
    expect(programFor(h, h.tests[0], 'name = input()\nprint(name)')).toEqual({ code: 'name = input()\nprint(name)', stdin: 'Amina' });
  });

  it('ignores trailing spaces and blank lines at the ends when comparing', () => {
    expect(normalizeOutput('a  \nb\n\n')).toBe('a\nb');
    expect(normalizeOutput('\n\nx')).toBe('x');
    expect(testLabel({ expr: 'f(1)', expected: '1' })).toBe('f(1)');
    expect(testLabel({ stdin: 'a', expected: 'b', label: 'name a' })).toBe('name a');
  });
});

describe('checking with a scripted runner', () => {
  const challenge = getChallenge('py-even')!;
  const ok = (text: string): RunResult => ({ ok: true, lines: [{ stream: 'out', text }], ms: 1 });

  it('passes when every test prints what is expected', async () => {
    const answers = ['True', 'False', 'True'];
    let i = 0;
    const report = await checkChallenge(challenge, 'code', async () => ok(answers[i++]));
    expect(report).toMatchObject({ passed: 3, total: 3, solved: true, stoppedEarly: false });
  });

  it('reports what each test got, and does not solve on a partial pass', async () => {
    const answers = ['True', 'True', 'True'];
    let i = 0;
    const report = await checkChallenge(challenge, 'code', async () => ok(answers[i++]));
    expect(report.solved).toBe(false);
    expect(report.passed).toBe(2);
    expect(report.outcomes[1]).toMatchObject({ label: 'is_even(7)', expected: 'False', got: 'True', passed: false });
  });

  it('says a missing function is missing, and hides the line number of the hidden test line', async () => {
    const report = await checkChallenge(challenge, 'x = 1', async () => ({ ok: false, lines: [], ms: 1, error: { name: 'NameError', message: "name 'is_even' is not defined", line: 2 } }));
    expect(report.outcomes[0].problem).toBe('Your code does not define is_even.');
    expect(report.outcomes[0].tip).toContain('def');
    expect(report.solved).toBe(false);

    const other = await checkChallenge(challenge, 'x = 1', async () => ({ ok: false, lines: [], ms: 1, error: { name: 'TypeError', message: 'bad', line: 9 } }));
    expect(other.outcomes[0].problem).toBe('TypeError: bad');
  });

  it('stops at the first run that ran too long', async () => {
    let runs = 0;
    const report = await checkChallenge(challenge, 'while True: pass', async () => {
      runs += 1;
      return { ok: false, lines: [], ms: 15000, timedOut: true, error: { name: 'TimeoutError', message: 'too long' } };
    });
    expect(runs).toBe(1);
    expect(report.stoppedEarly).toBe(true);
    expect(report.solved).toBe(false);
  });

  it('reports progress as the tests run', async () => {
    const seen: number[] = [];
    await checkChallenge(challenge, 'code', async () => ok('True'), (done) => seen.push(done));
    expect(seen).toEqual([0, 1, 2]);
  });
});

describe('the challenges really work', () => {
  (py ? it : it.skip)('every Python worked answer passes its own tests with real Python, and no starter does', async () => {
    for (const c of CHALLENGES.filter((x) => x.language === 'python')) {
      const solved = await checkChallenge(c, c.solution, async (job) => runForReal('python', job.code, job.stdin));
      expect({ id: c.id, ...solved.outcomes.filter((o) => !o.passed).map((o) => ({ label: o.label, got: o.got, problem: o.problem })) }).toEqual({ id: c.id });
      expect(solved.solved).toBe(true);
      const starter = await checkChallenge(c, c.starter, async (job) => runForReal('python', job.code, job.stdin));
      expect({ id: c.id, solved: starter.solved }).toEqual({ id: c.id, solved: false });
    }
  }, 120000);

  (node ? it : it.skip)('every JavaScript worked answer passes its own tests with real Node, and no starter does', async () => {
    for (const c of CHALLENGES.filter((x) => x.language === 'javascript')) {
      const solved = await checkChallenge(c, c.solution, async (job) => runForReal('javascript', job.code, job.stdin));
      expect({ id: c.id, ...solved.outcomes.filter((o) => !o.passed).map((o) => ({ label: o.label, got: o.got, problem: o.problem })) }).toEqual({ id: c.id });
      expect(solved.solved).toBe(true);
      const starter = await checkChallenge(c, c.starter, async (job) => runForReal('javascript', job.code, job.stdin));
      expect({ id: c.id, solved: starter.solved }).toEqual({ id: c.id, solved: false });
    }
  }, 120000);
});

describe('progress and rewards', () => {
  it('pays only the first time a challenge is solved, and forgets drafts on reset', () => {
    const s = useChallengeStore.getState();
    s.reset();
    s.setDraft('py-double', 'def double(n):\n    return n * 2\n');
    expect(useChallengeStore.getState().drafts['py-double']).toContain('return');
    expect(useChallengeStore.getState().recordSolved('py-double')).toBe(true);
    expect(useChallengeStore.getState().recordSolved('py-double')).toBe(false);
    for (let i = 0; i < MISSES_FOR_ANSWER; i += 1) useChallengeStore.getState().recordMiss('py-even');
    expect(useChallengeStore.getState().misses['py-even']).toBe(MISSES_FOR_ANSWER);
    useChallengeStore.getState().clearDraft('py-even');
    expect(useChallengeStore.getState().misses['py-even']).toBe(0);
    useChallengeStore.getState().reset();
    expect(useChallengeStore.getState().solved).toEqual({});
  });

  it('pays the Lab 10 XP a solve, inside the daily cap, and earns the badges by count', () => {
    expect(ACTION_XP.solve).toBe(10);
    let state = initialLabState('2026-10-11');
    state = applyAction(state, 'solve', 'py-double', undefined, '2026-10-11');
    expect(state.day.xp).toBe(10);
    expect(state.totals.solve).toBe(1);
    for (const id of ['py-even', 'py-area', 'py-grade', 'py-sum-to']) state = applyAction(state, 'solve', id, undefined, '2026-10-11');
    // Five solves in a day would be 50 XP: the daily cap stops it at 30.
    expect(state.day.xp).toBe(DAILY_ACTION_XP_CAP);
    expect(state.totals.solve).toBe(5);
    expect(earnedBadges(state).map((b) => b.id)).toContain('problem-solver');
    expect(earnedBadges(state).map((b) => b.id)).not.toContain('code-champion');
    expect(emptyDay('x').xp).toBe(0);
  });
});
