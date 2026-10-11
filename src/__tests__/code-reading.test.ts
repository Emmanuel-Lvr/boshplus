import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { canArrange, correctCount, emptySlots, hintFor, isCorrect, isFull, makePuzzle, misplaced, place, remaining, splitAnswer, take, MAX_PUZZLE_LINES, MIN_PUZZLE_LINES, type Slots } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, getChallenge } from '@/studytools/code/challenges';
import { allQuestions, AUTHORED_QUESTIONS, AUTHORED_SOURCE, deriveQuestions, distractorsFor, pickRound } from '@/studytools/code/predict';
import { ACTION_XP, applyAction, initialLabState } from '@/studytools/game/lab';

const py = spawnSync('python3', ['--version']).status === 0;
const node = spawnSync('node', ['--version']).status === 0;
const gpp = spawnSync('g++', ['--version']).status === 0;

describe('arranging the lines', () => {
  it('splits an answer into a header and the lines to arrange, dropping blank lines', () => {
    const { fixed, lines } = splitAnswer('#include <iostream>\nusing namespace std;\n\nint f(int n) {\n    return n * 2;\n}\n');
    expect(fixed).toEqual(['#include <iostream>', 'using namespace std;']);
    expect(lines).toEqual(['int f(int n) {', '    return n * 2;', '}']);
  });

  it('makes a puzzle for the challenges with a few lines, and none for one-liners or SQL', () => {
    const sql = getChallenge('sql-names')!;
    expect(canArrange(sql)).toBe(false);
    expect(makePuzzle(sql)).toBeNull();
    const eligible = CHALLENGES.filter(canArrange);
    expect(eligible.length).toBeGreaterThanOrEqual(15);
    for (const c of eligible) {
      const { lines } = splitAnswer(c.solution);
      expect(lines.length).toBeGreaterThanOrEqual(MIN_PUZZLE_LINES);
      expect(lines.length).toBeLessThanOrEqual(MAX_PUZZLE_LINES);
    }
  });

  /** Fills every slot from the shuffled pieces in the order of `ids` (indices into the answer). */
  const fill = (puzzle: NonNullable<ReturnType<typeof makePuzzle>>, order: number[]): Slots => order.map((i) => puzzle.lines[i]);

  it('shuffles the lines but never into the answer, and the same way every time', () => {
    for (const c of CHALLENGES.filter(canArrange)) {
      const puzzle = makePuzzle(c)!;
      expect(puzzle.pieces).toHaveLength(puzzle.lines.length);
      expect(puzzle.pieces.every((p, i) => p.text === puzzle.lines[i].text)).toBe(false);
      expect([...puzzle.pieces].sort((a, b) => a.id - b.id)).toEqual(puzzle.lines);
      expect(makePuzzle(c)!.pieces.map((p) => p.id)).toEqual(puzzle.pieces.map((p) => p.id));
    }
  });

  it('puts a line in the first empty slot, or in the one chosen, and leaves the others where they are when one is taken back', () => {
    const puzzle = makePuzzle(getChallenge('py-sum-to')!)!;
    let slots = emptySlots(puzzle);
    expect(isFull(slots)).toBe(false);
    slots = place(slots, puzzle.lines[0]);
    slots = place(slots, puzzle.lines[1]);
    slots = place(slots, puzzle.lines[2], 4);
    expect(slots.map((s) => s?.id ?? null)).toEqual([0, 1, null, null, 2]);
    // The chosen slot is taken: it goes in the first empty one. A line already placed is not placed twice.
    slots = place(slots, puzzle.lines[3], 0);
    expect(slots.map((s) => s?.id ?? null)).toEqual([0, 1, 3, null, 2]);
    expect(place(slots, puzzle.lines[3])).toBe(slots);
    // Taking one back leaves a hole: the lines after it do not slide up.
    const holed = take(slots, 1);
    expect(holed.map((s) => s?.id ?? null)).toEqual([0, null, 3, null, 2]);
    expect(take(holed, 1)).toBe(holed);
    expect(remaining(holed, puzzle).map((p) => p.id).sort()).toEqual([1, 4]);
  });

  it('is exactly right only when every slot has the answer\'s line, and says which are wrong', () => {
    const puzzle = makePuzzle(getChallenge('py-sum-to')!)!;
    const right = fill(puzzle, [0, 1, 2, 3, 4]);
    expect(isCorrect(right, puzzle)).toBe(true);
    expect(correctCount(right, puzzle)).toBe(5);
    const swapped = fill(puzzle, [1, 0, 2, 3, 4]);
    expect(isCorrect(swapped, puzzle)).toBe(false);
    expect(misplaced(swapped, puzzle)).toEqual([0, 1]);
    expect(correctCount(swapped, puzzle)).toBe(3);
    // An empty slot is not wrong, just not done.
    const partial = [...right];
    partial[2] = null;
    expect(misplaced(partial, puzzle)).toEqual([]);
    expect(isCorrect(partial, puzzle)).toBe(false);
  });

  it('does not accept a program that only works by accident, such as the function line below its variable', () => {
    // `let total = 0;` before `function sumTo(n) {` makes total a global: the tests pass once, but it is not the answer.
    const puzzle = makePuzzle(getChallenge('js-sum-to')!)!;
    const texts = puzzle.lines.map((l) => l.text);
    const accidental = fill(puzzle, [1, 0, 2, 3, 4, 5, 6].slice(0, puzzle.lines.length));
    expect(texts[0]).toContain('function sumTo');
    expect(isCorrect(accidental, puzzle)).toBe(false);
  });

  it('treats two lines with the same text as interchangeable', () => {
    const puzzle = makePuzzle(getChallenge('js-grade')!)!;
    // Every closing brace line is the same text: any of them in any closing place reads the same.
    expect(isCorrect(puzzle.lines.map((l) => ({ id: 99, text: l.text })), puzzle)).toBe(true);
  });

  it('hints at the first thing to fix: a wrong line before an empty slot, else the line that belongs next', () => {
    const puzzle = makePuzzle(getChallenge('py-sum-to')!)!;
    expect(hintFor(emptySlots(puzzle), puzzle)).toEqual({ kind: 'place', slot: 0, piece: puzzle.lines[0] });
    const started = place(place(emptySlots(puzzle), puzzle.lines[0]), puzzle.lines[1]);
    expect(hintFor(started, puzzle)).toEqual({ kind: 'place', slot: 2, piece: puzzle.lines[2] });
    // A mistake in slot 0 comes before the empty slots.
    const wrongFirst = place(emptySlots(puzzle), puzzle.lines[3]);
    expect(hintFor(wrongFirst, puzzle)).toEqual({ kind: 'take', slot: 0 });
    // Nothing to say when it is all right.
    expect(hintFor(fill(puzzle, [0, 1, 2, 3, 4]), puzzle)).toBeNull();
  });
});

describe('predicting the output', () => {
  it('has hand-written questions in every language that runs code, each with one right answer among four', () => {
    expect(new Set(AUTHORED_QUESTIONS.map((q) => q.language))).toEqual(new Set(['python', 'javascript', 'cpp']));
    for (const q of AUTHORED_QUESTIONS) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.explanation.length).toBeGreaterThan(10);
    }
  });

  it('makes questions from challenges, with a right answer that is a real expected result', () => {
    const c = getChallenge('py-even')!;
    const qs = deriveQuestions(c);
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(c.tests.map((t) => t.expected)).toContain(q.options[q.answer]);
      expect(q.prompt).toMatch(/What does print\(is_even\(\d\)\) show\?/);
    }
    // SQL: the data is shown with the query, and the other data set's rows are one of the wrong answers.
    const sql = deriveQuestions(getChallenge('sql-pass')!)[0];
    expect(sql.data).toContain('CREATE TABLE');
    expect(sql.options).toContain(getChallenge('sql-pass')!.tests[1].expected);
    expect(sql.options[sql.answer]).toBe(getChallenge('sql-pass')!.tests[0].expected);
  });

  it('keeps the line that sets up an array out of the prompt and shows it as code', () => {
    const q = deriveQuestions(getChallenge('cpp-count-even')!)[0];
    expect(q.setup).toBe('int data[5] = {3, 8, 5, 10, 2};');
    expect(q.prompt).toBe('What does cout << (countEven(data, 5)) show?');
    expect(deriveQuestions(getChallenge('py-even')!)[0].setup).toBeUndefined();
  });

  it('writes believable wrong answers and never the right one', () => {
    expect(distractorsFor('8', ['0', '-6'], 'python').slice(0, 3)).toEqual(['0', '-6', '9']);
    expect(distractorsFor('True', [], 'python')).toEqual(['False', 'None', 'An error message', 'Nothing is printed']);
    expect(distractorsFor('true', [], 'javascript')).toEqual(['false', 'undefined', 'An error message', 'Nothing is printed']);
    for (const q of allQuestions()) {
      expect(q.options.filter((o) => o === q.options[q.answer])).toHaveLength(1);
    }
  });

  it('has a few hundred questions with unique ids', () => {
    const all = allQuestions();
    expect(all.length).toBeGreaterThan(70);
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
  });

  it('brings back the questions answered wrong first, but never a round of only review', () => {
    const all = allQuestions();
    const python = all.filter((q) => q.language === 'python');
    const missed = Object.fromEntries(python.slice(0, 6).map((q) => [q.id, 1]));
    const round = pickRound(all, 'python', {}, 'm', 5, missed);
    expect(round).toHaveLength(5);
    // Three to review at most, and the rest are new questions.
    expect(round.filter((q) => missed[q.id] !== undefined)).toHaveLength(3);
    expect(round.slice(0, 3).every((q) => missed[q.id] !== undefined)).toBe(true);
    // When there is little to review, all of it is in.
    const one = pickRound(all, 'python', {}, 'm', 5, { [python[0].id]: 1 });
    expect(one[0].id).toBe(python[0].id);
  });

  it('picks a round of five, unanswered ones first, in the language asked for', () => {
    const all = allQuestions();
    const round = pickRound(all, 'python', {}, 'a');
    expect(round).toHaveLength(5);
    expect(round.every((q) => q.language === 'python')).toBe(true);
    expect(pickRound(all, 'python', {}, 'a').map((q) => q.id)).toEqual(round.map((q) => q.id));
    expect(pickRound(all, 'python', {}, 'b').map((q) => q.id)).not.toEqual(round.map((q) => q.id));
    // Everything but three is already right: those three come first.
    const python = all.filter((q) => q.language === 'python');
    const answered = Object.fromEntries(python.slice(3).map((q) => [q.id, 1]));
    expect(pickRound(all, 'python', answered, 'c').slice(0, 3).every((q) => answered[q.id] === undefined)).toBe(true);
  });
});

describe('the hand-written programs really print what the answer says', () => {
  const run = (language: string, code: string): string => {
    const dir = mkdtempSync(join(tmpdir(), 'bosh-predict-'));
    let r;
    if (language === 'python') {
      writeFileSync(join(dir, 'm.py'), code);
      r = spawnSync('python3', ['-I', join(dir, 'm.py')], { encoding: 'utf8', timeout: 10000 });
    } else if (language === 'javascript') {
      writeFileSync(join(dir, 'm.js'), code);
      r = spawnSync('node', [join(dir, 'm.js')], { encoding: 'utf8', timeout: 10000 });
    } else {
      writeFileSync(join(dir, 'm.cpp'), code);
      spawnSync('g++', ['-std=c++17', '-o', join(dir, 'm'), join(dir, 'm.cpp')], { encoding: 'utf8', timeout: 60000 });
      r = spawnSync(join(dir, 'm'), [], { encoding: 'utf8', timeout: 10000 });
    }
    return (r.stdout ?? '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();
  };
  const available: Record<string, boolean> = { python: py, javascript: node, cpp: gpp };
  for (const language of ['python', 'javascript', 'cpp']) {
    (available[language] ? it : it.skip)(`${language}`, () => {
      for (const q of AUTHORED_SOURCE.filter((s) => s.language === language)) {
        expect({ id: q.id, printed: run(language, q.code) }).toEqual({ id: q.id, printed: q.output });
      }
    }, 120000);
  }
});

describe('progress and rewards for the reading modes', () => {
  it('pays only the first time a puzzle is put in order or a question is answered right', () => {
    const s = useChallengeStore.getState();
    s.reset();
    expect(useChallengeStore.getState().recordArranged('py-sum-to')).toBe(true);
    expect(useChallengeStore.getState().recordArranged('py-sum-to')).toBe(false);
    useChallengeStore.getState().recordMissed('py-slice');
    expect(useChallengeStore.getState().missed['py-slice']).toBeDefined();
    expect(useChallengeStore.getState().recordAnswered('py-slice')).toBe(true);
    // Answering right takes it off the list to look at again.
    expect(useChallengeStore.getState().missed['py-slice']).toBeUndefined();
    expect(useChallengeStore.getState().recordAnswered('py-slice')).toBe(false);
    useChallengeStore.getState().reset();
    expect(useChallengeStore.getState().arranged).toEqual({});
    expect(useChallengeStore.getState().answered).toEqual({});
    expect(useChallengeStore.getState().missed).toEqual({});
  });

  it('pays the Lab 5 XP for a puzzle and 3 for a question, inside the daily cap', () => {
    expect(ACTION_XP.arrange).toBe(5);
    expect(ACTION_XP.predict).toBe(3);
    let state = initialLabState('2026-10-12');
    state = applyAction(state, 'arrange', 'py-sum-to', undefined, '2026-10-12');
    state = applyAction(state, 'predict', 'py-slice', undefined, '2026-10-12');
    expect(state.day.xp).toBe(8);
    expect(state.totals.arrange).toBe(1);
    expect(state.totals.predict).toBe(1);
  });
});
