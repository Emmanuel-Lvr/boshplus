import { beforeEach, describe, expect, it } from '@jest/globals';

import { courseLessons, getActiveCourse, lessonScoreKey } from '@/content';
import { getSamplePapers } from '@/data/past-questions';
import { prioritise, resolveMistakes, snapshotOf } from '@/data/mistakes';
import { toQuiz } from '@/questions/bank';
import { WEAK_BELOW, weakLessonIds } from '@/questions/weak';
import { MAX_SAVED_MISTAKES, mistakeKey, useMistakesStore, type Mistake, type MistakeSnapshot } from '@/store/mistakes';
import { mergeMistake } from '@/sync/merge';

const course = getActiveCourse('GCE_AL', ['al-math'])!;
const lesson = courseLessons(course)[0];
const bankKey = `GCE_AL|en|lesson:${lesson.id}`;

const quiz = toQuiz({ id: 'gq1', prompt: 'What is 2 + 2?', options: ['3', '4', '5', '22'], correct: 1, explanation: 'Add them.', hint: 'Count on.' });
const snapshot: MistakeSnapshot = snapshotOf(quiz, { label: lesson.title, subjectId: 'al-math' });

beforeEach(() => {
  useMistakesStore.setState({ items: {}, lastReview: null });
});

describe('a mistake saved whole', () => {
  it('keeps the question itself, so it can be asked again whatever the AI writes later', () => {
    useMistakesStore.getState().record(bankKey, 'gq1', 0, snapshot);
    const entries = resolveMistakes('GCE_AL', useMistakesStore.getState().items);
    expect(entries).toHaveLength(1);
    expect(entries[0].question).toMatchObject({ id: 'gq1', prompt: 'What is 2 + 2?', options: ['3', '4', '5', '22'], correct: 1, tip: 'Count on.', xp: 10 });
    expect(entries[0].question.explanation).toEqual([{ text: 'Add them.' }]);
    expect(entries[0].origin).toEqual({ id: bankKey, label: lesson.title });
    expect(entries[0].subject.id).toBe('al-math');
  });

  it('counts each wrong answer, and keeps the saved question when it is recorded again without one', () => {
    const { record } = useMistakesStore.getState();
    record(bankKey, 'gq1', 0, snapshot);
    record(bankKey, 'gq1', 2);
    const m = useMistakesStore.getState().items[mistakeKey(bankKey, 'gq1')];
    expect(m.wrongCount).toBe(2);
    expect(m.lastPicked).toBe(2);
    expect(m.question?.prompt).toBe('What is 2 + 2?');
    expect(m.label).toBe(lesson.title);
  });

  it('only shows a saved question on the path it was written for', () => {
    useMistakesStore.getState().record(bankKey, 'gq1', 0, snapshot);
    expect(resolveMistakes('GCE_OL', useMistakesStore.getState().items)).toHaveLength(0);
    expect(resolveMistakes('HND', useMistakesStore.getState().items)).toHaveLength(0);
  });

  it('files a question with no known subject under the path’s first subject rather than losing it', () => {
    useMistakesStore.getState().record(bankKey, 'gq1', 0, { ...snapshot, subjectId: undefined });
    const [entry] = resolveMistakes('GCE_AL', useMistakesStore.getState().items);
    expect(entry.subject.academicPath).toBe('GCE_AL');
  });

  it('keeps at most 300 saved questions, dropping the oldest', () => {
    const items: Record<string, Mistake> = {};
    for (let i = 0; i < MAX_SAVED_MISTAKES; i++) items[mistakeKey(bankKey, `q${i}`)] = { key: mistakeKey(bankKey, `q${i}`), paperId: bankKey, questionId: `q${i}`, lastPicked: 0, wrongCount: 1, addedAt: 1000 + i, ...snapshot };
    useMistakesStore.setState({ items });
    useMistakesStore.getState().record(bankKey, 'newest', 1, snapshot);
    const after = useMistakesStore.getState().items;
    expect(Object.keys(after)).toHaveLength(MAX_SAVED_MISTAKES);
    expect(after[mistakeKey(bankKey, 'q0')]).toBeUndefined();
    expect(after[mistakeKey(bankKey, 'newest')]).toBeDefined();
  });

  it('is ordered like any other mistake: most missed first', () => {
    const { record } = useMistakesStore.getState();
    record(bankKey, 'a', 0, snapshot);
    record(bankKey, 'b', 0, snapshot);
    record(bankKey, 'b', 1);
    const order = prioritise(resolveMistakes('GCE_AL', useMistakesStore.getState().items)).map((e) => e.question.id);
    expect(order).toEqual(['b', 'a']);
  });
});

describe('mistakes from the old fixed papers', () => {
  it('still resolve from their paper, and say they came from sample questions rather than a real exam year', () => {
    const paper = getSamplePapers('GCE_AL')[0];
    const q = paper.questions[0];
    useMistakesStore.getState().record(paper.id, q.id, (q.correct + 1) % q.options.length);
    const [entry] = resolveMistakes('GCE_AL', useMistakesStore.getState().items);
    expect(entry.origin).toEqual({ id: paper.id, label: 'Sample questions' });
    expect(entry.question.prompt).toBe(q.prompt);
  });
});

describe('merging two phones', () => {
  const base = { key: 'k', paperId: bankKey, questionId: 'gq1', lastPicked: 0, wrongCount: 1, addedAt: 5 };
  const withQuestion = { ...base, ...snapshot };

  it('keeps the saved question even when the other phone, which has not saved questions whole, saw more wrong answers', () => {
    const old = { ...base, wrongCount: 3, lastPicked: 2 };
    const merged = mergeMistake(withQuestion, old);
    expect(merged.question).toEqual(snapshot.question);
    expect(merged.wrongCount).toBe(3);
    expect(merged.lastPicked).toBe(2);
  });

  it('gives the same result whichever phone merges, so they never overwrite each other for ever', () => {
    const old = { ...base, wrongCount: 3, lastPicked: 2 };
    expect(mergeMistake(withQuestion, old)).toEqual(mergeMistake(old, withQuestion));
    expect(mergeMistake(withQuestion, { ...withQuestion, wrongCount: 2 })).toEqual(mergeMistake({ ...withQuestion, wrongCount: 2 }, withQuestion));
  });

  it('leaves an old-style mistake as it was', () => {
    expect(mergeMistake(base, { ...base, wrongCount: 2 })).not.toHaveProperty('question');
  });
});

describe('weakLessonIds', () => {
  const [a, b, c] = courseLessons(course);

  it('flags lessons scored below the pass mark, and not unscored ones', () => {
    const scores = { [lessonScoreKey(a.id)]: { correct: 2, total: 6 }, [lessonScoreKey(b.id)]: { correct: 5, total: 6 } };
    expect(WEAK_BELOW).toBe(70);
    expect([...weakLessonIds(course, scores, {})]).toEqual([a.id]);
  });

  it('flags lessons that still have a wrong AI-written question', () => {
    useMistakesStore.getState().record(`GCE_AL|en|lesson:${c.id}`, 'x', 0, snapshot);
    expect([...weakLessonIds(course, {}, useMistakesStore.getState().items)]).toEqual([c.id]);
  });
});
