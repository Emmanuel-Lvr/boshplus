import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseCandidate } from '@/server/challenge';
import { checkChallenge, normalizeOutput, programFor, testLabel } from '@/studytools/code/challengeCheck';
import { candidateProblem, makeChallenge } from '@/studytools/code/generate';
import { CHALLENGE_TOPIC_LIST, topicsForLanguage } from '@/studytools/code/topics';
import { CHALLENGES, challengesFor, getChallenge, nextChallenge, type Challenge } from '@/studytools/code/challenges';
import { useChallengeStore, MISSES_FOR_ANSWER } from '@/studytools/code/challengeStore';
import { applyAction, BADGES, emptyDay, ACTION_XP, DAILY_ACTION_XP_CAP, initialLabState, earnedBadges, QUEST_DEFS, questCount, questDone, dayFor } from '@/studytools/game/lab';
import type { RunResult } from '@/studytools/code/runner';

const py = spawnSync('python3', ['--version']).status === 0;
const node = spawnSync('node', ['--version']).status === 0;
const gpp = spawnSync('g++', ['--version']).status === 0;

/** SQL, run for real with Python's own sqlite3 (the same SQLite the app runs): every statement in turn, keeping each SELECT's rows. */
const SQL_RUNNER = `
import sqlite3, sys, json
conn = sqlite3.connect(':memory:')
sql = sys.stdin.read()
tables = []
error = None
buf = ''
for line in sql.splitlines(keepends=True):
    buf += line
    if sqlite3.complete_statement(buf):
        statement = buf.strip()
        buf = ''
        if not statement or all(l.strip().startswith('--') or not l.strip() for l in statement.splitlines()):
            continue
        try:
            cur = conn.execute(statement)
            if cur.description:
                tables.append({'columns': [d[0] for d in cur.description], 'rows': [list(r) for r in cur.fetchall()], 'truncated': False, 'total': 0})
        except Exception as e:
            error = {'name': type(e).__name__, 'message': str(e)}
            break
print(json.dumps({'tables': tables, 'error': error}))
`;

/** Runs a program for real, the way the app's runner does: it prints, it can read the answers from stdin. */
function runForReal(language: Challenge['language'], code: string, stdin: string): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'bosh-challenge-'));
  const started = Date.now();
  if (language === 'sql') {
    const r = spawnSync('python3', ['-I', '-c', SQL_RUNNER], { input: code, encoding: 'utf8', timeout: 10000 });
    const data = JSON.parse(r.stdout || '{"tables":[],"error":null}') as { tables: NonNullable<RunResult['tables']>; error: { name: string; message: string } | null };
    return { ok: data.error === null, lines: [], tables: data.tables, ms: Date.now() - started, error: data.error ?? undefined };
  }
  let r;
  if (language === 'python') {
    const file = join(dir, 'main.py');
    writeFileSync(file, code);
    r = spawnSync('python3', ['-I', file], { input: stdin, encoding: 'utf8', timeout: 10000 });
  } else if (language === 'cpp') {
    const file = join(dir, 'main.cpp');
    writeFileSync(file, code);
    const built = spawnSync('g++', ['-std=c++17', '-o', join(dir, 'main'), file], { encoding: 'utf8', timeout: 30000 });
    if (built.status !== 0) {
      return { ok: false, lines: [], ms: Date.now() - started, error: { name: 'CompileError', message: (built.stderr ?? '').split('\n').find((l) => /error/.test(l)) ?? 'did not compile' } };
    }
    r = spawnSync(join(dir, 'main'), [], { input: stdin, encoding: 'utf8', timeout: 10000 });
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
      for (const t of c.tests) expect(typeof t.expected).toBe('string');
    }
  });

  it('offers both languages and every level, easiest first', () => {
    expect(new Set(CHALLENGES.map((c) => c.language))).toEqual(new Set(['python', 'javascript', 'cpp', 'sql']));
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
  const available: Record<Challenge['language'], boolean> = { python: py, javascript: node, cpp: gpp, sql: py };
  for (const language of ['python', 'javascript', 'cpp', 'sql'] as const) {
    (available[language] ? it : it.skip)(`every ${language} worked answer passes its own tests for real, and no starter does`, async () => {
      for (const c of CHALLENGES.filter((x) => x.language === language)) {
        const solved = await checkChallenge(c, c.solution, async (job) => runForReal(language, job.code, job.stdin));
        expect({ id: c.id, failed: solved.outcomes.filter((o) => !o.passed).map((o) => ({ label: o.label, got: o.got, problem: o.problem })) }).toEqual({ id: c.id, failed: [] });
        expect(solved.solved).toBe(true);
        const starter = await checkChallenge(c, c.starter, async (job) => runForReal(language, job.code, job.stdin));
        expect({ id: c.id, solved: starter.solved }).toEqual({ id: c.id, solved: false });
      }
    }, 240000);
  }

  it('gives C++ and SQL tasks the pieces they need', () => {
    for (const c of CHALLENGES.filter((x) => x.language === 'sql')) {
      expect(c.setup).toContain('CREATE TABLE');
      expect(c.tests.length).toBeGreaterThanOrEqual(2);
      // A second data set, so a query with the answer typed in cannot pass.
      expect(c.tests.some((t) => t.setup !== undefined)).toBe(true);
    }
    for (const c of CHALLENGES.filter((x) => x.language === 'cpp')) {
      expect(c.starter).toContain('#include <iostream>');
      expect(c.starter).not.toMatch(/\bmain\s*\(/);
    }
  });
});

describe('building C++ and SQL runs', () => {
  it('adds a main that prints the expression for C++, after any lines the test declares first', () => {
    const c = getChallenge('cpp-count-even')!;
    const program = programFor(c, c.tests[0], c.starter);
    expect(program.code).toContain('int main() {\n    int data[5] = {3, 8, 5, 10, 2};\n    cout << (countEven(data, 5)) << endl;');
  });

  it('runs the data first for SQL, using the test\'s own data when it has some', () => {
    const c = getChallenge('sql-names')!;
    expect(programFor(c, c.tests[0], 'SELECT name FROM students;').code.startsWith("CREATE TABLE students")).toBe(true);
    expect(programFor(c, c.tests[1], 'SELECT name FROM students;').code).toContain("'Ben'");
  });

  it('compares SQL rows in any order unless the task asks for an order', async () => {
    const unordered = getChallenge('sql-pass')!;
    const table = (rows: string[][]): RunResult => ({ ok: true, lines: [], ms: 1, tables: [{ columns: ['name'], rows, truncated: false, total: rows.length }] });
    const reversed = await checkChallenge(unordered, 'x', async () => table([['Paul'], ['Mercy'], ['Amina']]));
    expect(reversed.outcomes[0].passed).toBe(true);
    const ordered = getChallenge('sql-order')!;
    const wrongWay = await checkChallenge(ordered, 'x', async () => ({ ok: true, lines: [], ms: 1, tables: [{ columns: ['name', 'mark'], rows: [['Grace', 38], ['Joe', 45], ['Paul', 62], ['Amina', 78], ['Mercy', 91]], truncated: false, total: 5 }] }));
    expect(wrongWay.outcomes[0].passed).toBe(false);
  });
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

describe('the daily quest', () => {
  const quest = QUEST_DEFS.find((q) => q.id === 'solve')!;

  it('is in the pool and points at the challenge list', () => {
    expect(quest).toBeDefined();
    expect(quest.href).toBe('/study-tools/code-challenges');
    expect(quest.target).toBe(1);
  });

  it('counts a first solve, and counts a repeat solve without paying XP again', () => {
    let state = initialLabState('2026-10-11');
    expect(questDone(dayFor(state, '2026-10-11'), quest)).toBe(false);
    state = applyAction(state, 'redo', 'py-double', undefined, '2026-10-11');
    expect(ACTION_XP.redo).toBe(0);
    expect(state.day.xp).toBe(0);
    expect(questCount(dayFor(state, '2026-10-11'), quest)).toBe(1);
    expect(questDone(dayFor(state, '2026-10-11'), quest)).toBe(true);
    // A first solve counts too, and pays.
    const first = applyAction(initialLabState('2026-10-11'), 'solve', 'py-even', undefined, '2026-10-11');
    expect(questDone(dayFor(first, '2026-10-11'), quest)).toBe(true);
    expect(first.day.xp).toBe(10);
  });
});

describe('challenges written by the AI', () => {
  const good = {
    title: 'Triple it',
    topic: 'arithmetic',
    brief: 'Write a function triple(n) that returns n multiplied by 3.',
    starter: 'def triple(n):\n    pass\n',
    hint: 'Multiply by 3.',
    solution: 'def triple(n):\n    return n * 3\n',
    tests: [
      { expr: 'triple(2)', expected: '6' },
      { expr: 'triple(0)', expected: '0' },
      { expr: 'triple(-1)', expected: '-3' },
    ],
  };

  it('reads a model reply, even wrapped in a code fence, and trims what is too long', () => {
    const c = parseCandidate('```json\n' + JSON.stringify(good) + '\n```', 'python');
    expect(c).toMatchObject({ title: 'Triple it', tests: [{ expr: 'triple(2)', expected: '6' }, { expr: 'triple(0)' }, { expr: 'triple(-1)' }] });
    const long = parseCandidate(JSON.stringify({ ...good, brief: 'x'.repeat(2000) }), 'python');
    expect(long?.brief.length).toBeLessThanOrEqual(420);
  });

  it('refuses a reply that is missing parts or has too few tests', () => {
    expect(parseCandidate('not json at all', 'python')).toBeNull();
    expect(parseCandidate(JSON.stringify({ ...good, solution: '' }), 'python')).toBeNull();
    expect(parseCandidate(JSON.stringify({ ...good, tests: good.tests.slice(0, 2) }), 'python')).toBeNull();
    expect(parseCandidate(JSON.stringify({ ...good, tests: [{ expr: 'a()', expected: '' }, ...good.tests.slice(0, 2)] }), 'python')).toBeNull();
  });

  it('needs a table and two data sets for SQL, and keeps a C++ array line', () => {
    const sqlGood = {
      title: 'Names',
      topic: 'select',
      brief: 'Show every name.',
      hint: 'SELECT name.',
      setup: 'CREATE TABLE t (name TEXT);\nINSERT INTO t VALUES (\'a\');\n',
      starter: '-- Write your query below, then press Check.\n',
      solution: 'SELECT name FROM t;\n',
      tests: [{ label: 'the data', expected: 'a' }, { label: 'other', setup: 'CREATE TABLE t (name TEXT);\nINSERT INTO t VALUES (\'b\');\n', expected: 'b' }],
    };
    expect(parseCandidate(JSON.stringify(sqlGood), 'sql')?.tests).toHaveLength(2);
    expect(parseCandidate(JSON.stringify({ ...sqlGood, setup: 'nothing' }), 'sql')).toBeNull();
    const cpp = parseCandidate(
      JSON.stringify({ ...good, starter: '#include <iostream>\nusing namespace std;\nint f(int a[], int n) { return 0; }\n', solution: '#include <iostream>\nusing namespace std;\nint f(int a[], int n) { return n; }\n', tests: [{ before: 'int d[2] = {1, 2};', expr: 'f(d, 2)', expected: '2' }, { before: 'int d[3] = {1, 2, 3};', expr: 'f(d, 3)', expected: '3' }, { before: 'int d[2] = {5, 6};', expr: 'f(d, 2)', expected: '2' }] }),
      'cpp',
    );
    expect(cpp?.tests[0].before).toBe('int d[2] = {1, 2};');
  });

  it('names what is plainly wrong before running anything', () => {
    expect(candidateProblem({ ...good, starter: good.solution } as never, 'python')).toBe('the starter is the answer');
    expect(candidateProblem({ ...good, tests: [{ expr: 'a()', expected: '1' }, { expr: 'b()', expected: '1' }, { expr: 'c()', expected: '1' }] } as never, 'python')).toBe('every test expects the same thing');
    expect(candidateProblem({ ...good, starter: '#include <iostream>\nint main() { return 0; }\n' } as never, 'cpp')).toBe('it writes main');
    expect(candidateProblem(good as never, 'python')).toBeNull();
  });

  const scriptedRun = (answers: Record<string, string>) => async (job: { code: string; stdin: string }): Promise<RunResult> => {
    // The test expression is the last line of the program; a starter ("pass") returns None.
    const last = job.code.trim().split('\n').slice(-1)[0];
    const key = Object.keys(answers).find((k) => last.includes(k));
    const solved = job.code.includes('return n * 3');
    return { ok: true, lines: [{ stream: 'out', text: solved && key ? answers[key] : 'None' }], ms: 1 };
  };

  it('keeps a challenge whose own answer passes and whose starter does not', async () => {
    const result = await makeChallenge({
      request: { language: 'python', level: 1, topic: 'arithmetic', avoid: [] },
      fetchCandidate: async () => ({ ...good }),
      run: scriptedRun({ 'triple(2)': '6', 'triple(0)': '0', 'triple(-1)': '-3' }),
      newId: () => 'ai-test',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.challenge).toMatchObject({ id: 'ai-test', generated: true, language: 'python', level: 1, title: 'Triple it' });
      expect(result.tries).toBe(1);
    }
  });

  it('throws away a challenge whose own answer fails a test, and tries once more', async () => {
    let asked = 0;
    const result = await makeChallenge({
      request: { language: 'python', level: 1, topic: 'arithmetic', avoid: [] },
      // The writer's expected value is wrong (triple(2) is 6, not 7), so its own answer fails.
      fetchCandidate: async () => {
        asked += 1;
        return { ...good, tests: [{ expr: 'triple(2)', expected: '7' }, { expr: 'triple(0)', expected: '0' }, { expr: 'triple(-1)', expected: '-3' }] };
      },
      run: scriptedRun({ 'triple(2)': '6', 'triple(0)': '0', 'triple(-1)': '-3' }),
    });
    expect(result).toMatchObject({ ok: false, reason: 'unsound' });
    expect(asked).toBe(2);
  });

  it('accepts the second candidate when the first was wrong', async () => {
    let asked = 0;
    const result = await makeChallenge({
      request: { language: 'python', level: 1, topic: 'arithmetic', avoid: [] },
      fetchCandidate: async () => {
        asked += 1;
        return asked === 1 ? { ...good, tests: [{ expr: 'triple(2)', expected: '9' }, { expr: 'triple(0)', expected: '0' }, { expr: 'triple(-1)', expected: '-3' }] } : { ...good };
      },
      run: scriptedRun({ 'triple(2)': '6', 'triple(0)': '0', 'triple(-1)': '-3' }),
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.tries).toBe(2);
  });

  it('stops at once when the server cannot be reached, with its own words', async () => {
    let asked = 0;
    const result = await makeChallenge({
      request: { language: 'python', level: 1, topic: 'arithmetic', avoid: [] },
      fetchCandidate: async () => {
        asked += 1;
        throw new Error("I can't reach my books. Check your internet connection and try again.");
      },
      run: scriptedRun({}),
    });
    expect(result).toEqual({ ok: false, reason: 'error', message: "I can't reach my books. Check your internet connection and try again." });
    expect(asked).toBe(1);
  });

  it('knows its topics: every topic has a language, and every language has topics', () => {
    for (const t of CHALLENGE_TOPIC_LIST) expect(t.languages.length).toBeGreaterThan(0);
    for (const l of ['python', 'javascript', 'cpp', 'sql'] as const) expect(topicsForLanguage(l).length).toBeGreaterThanOrEqual(3);
  });
});
