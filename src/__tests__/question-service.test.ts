import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { AcademicProfile } from '@/academic';
import { courseLessons, findLesson, getActiveCourse } from '@/content';
import type { PracticeQuestion } from '@/lib/practice';
import { bankKey, mergeBank, toBankQuestions, type BankEntry } from '@/questions/bank';
import { BATCH, ensureBank, type EnsureDeps } from '@/questions/service';
import { LESSON_QUIZ, prepareDaily, prepareLessonQuiz, prepareUnitTest, dailyLessons, type SessionDeps } from '@/questions/session';
import type { BankScope } from '@/questions/scope';

const profile: AcademicProfile = { path: 'GCE_AL', subjects: ['al-math'] };
const course = getActiveCourse('GCE_AL', ['al-math'])!;
const lessons = courseLessons(course);
const lessonScope = (id: string): BankScope => ({ kind: 'lesson', id });
const keyOf = (id: string) => bankKey('GCE_AL', 'en', lessonScope(id));

let counter = 0;
const written = (n: number): PracticeQuestion => ({ prompt: `Question ${n} about the lesson?`, options: [`${n}a`, `${n}b`, `${n}c`, `${n}d`], correct: 1, explanation: `Because ${n}.`, verified: true });
const batchOf = (size: number, verified = true): PracticeQuestion[] => Array.from({ length: size }, () => ({ ...written(++counter), verified }));

/** A fake store and a fake server, so the logic is tested without a phone or a network. */
function world(opts: { consented?: boolean; fetch?: EnsureDeps['fetch'] } = {}) {
  const banks: Record<string, BankEntry> = {};
  const calls: { scope: BankScope; options: { count?: number; avoid?: string[] } }[] = [];
  const deps: EnsureDeps = {
    fetch: opts.fetch ?? (async (_p, scope, _l, options) => {
      calls.push({ scope, options });
      return batchOf(7);
    }),
    consented: () => opts.consented ?? true,
    entry: (key) => banks[key],
    add: (key, incoming) => {
      banks[key] = mergeBank(banks[key], incoming, 1);
    },
  };
  const ensure = ((p: AcademicProfile, scope: BankScope, language: 'en' | 'fr', need: number, consented: () => boolean) => ensureBank(p, scope, language, need, consented, deps)) as typeof ensureBank;
  const session: SessionDeps = { ensure, banks: () => banks, random: () => 0.5 };
  return { banks, calls, deps, session };
}

beforeEach(() => {
  counter = 0;
});

describe('ensureBank', () => {
  it('does nothing when enough unasked questions are already saved', async () => {
    const w = world();
    w.banks[keyOf('l1')] = mergeBank(undefined, toBankQuestions(batchOf(7)), 1);
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, w.deps)).toBe('ready');
    expect(w.calls).toHaveLength(0);
  });

  it('writes a batch, saves only the double-checked questions, and tells the writer what is already saved', async () => {
    const w = world({ fetch: async (_p, _s, _l, options) => [...batchOf(5), ...batchOf(2, false)].map((q, i) => (i === 0 ? { ...q, prompt: `${options.avoid?.length ?? 0} avoided` } : q)) });
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 4, () => true, w.deps)).toBe('filled');
    expect(w.banks[keyOf('l1')].questions).toHaveLength(5);
  });

  it('asks again for a second batch when the first leaves it short, but never a third', async () => {
    const w = world({ fetch: async () => batchOf(3) });
    const spy = jest.spyOn(w.deps, 'fetch');
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 12, () => true, w.deps)).toBe('partial');
    expect(spy).toHaveBeenCalledTimes(2);
    expect(w.banks[keyOf('l1')].questions).toHaveLength(6);
  });

  it('asks for a batch of eight, and passes the start of what it already has', async () => {
    const w = world();
    await ensureBank(profile, lessonScope('l1'), 'en', 12, () => true, w.deps);
    expect(w.calls[0].options.count).toBe(BATCH);
    expect(w.calls[0].options.avoid).toEqual([]);
    expect(w.calls[1].options.avoid).toHaveLength(7);
  });

  it('moves a mixed bank along the syllabus with each batch', async () => {
    const w = world();
    const scope: BankScope = { kind: 'mixed', group: 'al-math', round: 0 };
    await ensureBank(profile, scope, 'en', 12, () => true, w.deps);
    expect(w.calls.map((c) => (c.scope as { round: number }).round)).toEqual([0, 1]);
  });

  it('asks nothing until the student has agreed to use AI', async () => {
    const w = world({ consented: false });
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 6, () => false, w.deps)).toBe('no-consent');
    expect(w.calls).toHaveLength(0);
  });

  it('reports offline and failed apart, and saves nothing', async () => {
    const offline = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'offline' }); } });
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, offline.deps)).toBe('offline');
    const failed = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'server' }); } });
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, failed.deps)).toBe('failed');
    const nothingKept = world({ fetch: async () => batchOf(4, false) });
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, nothingKept.deps)).toBe('failed');
    expect(Object.keys(nothingKept.banks)).toEqual([]);
  });

  it('keeps what the first batch wrote when the second one fails', async () => {
    let n = 0;
    const w = world({ fetch: async () => { if (n++ === 0) return batchOf(7); throw Object.assign(new Error('x'), { code: 'server' }); } });
    expect(await ensureBank(profile, lessonScope('l1'), 'en', 12, () => true, w.deps)).toBe('partial');
    expect(w.banks[keyOf('l1')].questions).toHaveLength(7);
  });

  it('never asks twice for the same bank at once', async () => {
    const w = world();
    const spy = jest.spyOn(w.deps, 'fetch');
    const [a, b] = await Promise.all([ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, w.deps), ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, w.deps)]);
    expect([a, b]).toEqual(['filled', 'filled']);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('ensureBank when a second caller needs more than the one already running', () => {
  it('waits for the running request, then writes more if that was not enough for it', async () => {
    const w = world();
    const spy = jest.spyOn(w.deps, 'fetch');
    const small = ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, w.deps);
    const big = ensureBank(profile, lessonScope('l1'), 'en', 12, () => true, w.deps);
    expect(await small).toBe('filled');
    expect(await big).toBe('filled');
    expect(w.banks[keyOf('l1')].questions.length).toBeGreaterThanOrEqual(12);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('does not ask again behind a request that failed, and says what happened', async () => {
    const w = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'server' }); } });
    const spy = jest.spyOn(w.deps, 'fetch');
    const [a, b] = await Promise.all([ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, w.deps), ensureBank(profile, lessonScope('l1'), 'en', 12, () => true, w.deps)]);
    expect([a, b]).toEqual(['failed', 'failed']);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('a caller that needs no more than the running one just shares its result', async () => {
    const w = world();
    const spy = jest.spyOn(w.deps, 'fetch');
    const [a, b] = await Promise.all([ensureBank(profile, lessonScope('l1'), 'en', 6, () => true, w.deps), ensureBank(profile, lessonScope('l1'), 'en', 4, () => true, w.deps)]);
    expect([a, b]).toEqual(['filled', 'filled']);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('prepareLessonQuiz', () => {
  const ref = findLesson('GCE_AL', lessons[0].id)!;

  it('asks six AI-written questions about the lesson, remembers where each came from, and uses no built-in ones', async () => {
    const w = world();
    const set = await prepareLessonQuiz(profile, ref, 'en', () => true, w.session);
    expect(set.questions).toHaveLength(LESSON_QUIZ);
    expect(set.source).toBe('ai');
    expect(set.status).toBe('filled');
    expect(set.questions.every((q) => q.xp === 10)).toBe(true);
    for (const q of set.questions) expect(set.origins[q.id]).toEqual({ bankKey: keyOf(ref.lesson.id), label: ref.lesson.title, subjectId: 'al-math' });
    expect(set.questions.some((q) => ref.lesson.questions.some((b) => b.prompt === q.prompt))).toBe(false);
  });

  it('asks the questions it has not asked before, so a retake is fresh', async () => {
    const w = world();
    const first = await prepareLessonQuiz(profile, ref, 'en', () => true, w.session);
    const key = keyOf(ref.lesson.id);
    for (const q of first.questions) w.banks[key] = { ...w.banks[key], asked: { ...w.banks[key].asked, [q.id]: { n: 1, at: 5 } } };
    const second = await prepareLessonQuiz(profile, ref, 'en', () => true, w.session);
    expect(second.questions.filter((q) => first.questions.some((f) => f.id === q.id))).toHaveLength(0);
  });

  it('falls back to the built-in questions, marked as a backup set, when the phone is offline and nothing is saved', async () => {
    const w = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'offline' }); } });
    const set = await prepareLessonQuiz(profile, ref, 'en', () => true, w.session);
    expect(set.source).toBe('backup');
    expect(set.status).toBe('offline');
    expect(set.questions.map((q) => q.prompt)).toEqual(ref.lesson.questions.slice(0, LESSON_QUIZ).map((q) => q.prompt));
    expect(set.origins).toEqual({});
  });

  it('uses the AI questions it has and tops up from the built-in set when it has only a few', async () => {
    const w = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'server' }); } });
    w.banks[keyOf(ref.lesson.id)] = mergeBank(undefined, toBankQuestions(batchOf(2)), 1);
    const set = await prepareLessonQuiz(profile, ref, 'en', () => true, w.session);
    expect(set.source).toBe('mixed');
    expect(set.questions).toHaveLength(LESSON_QUIZ);
    expect(Object.keys(set.origins)).toHaveLength(2);
  });

  it('never asks the AI at all without consent, and still gives a full quiz', async () => {
    const w = world({ consented: false });
    const set = await prepareLessonQuiz(profile, ref, 'en', () => false, w.session);
    expect(w.calls).toHaveLength(0);
    expect(set.questions).toHaveLength(LESSON_QUIZ);
    expect(set.status).toBe('no-consent');
  });
});

describe('prepareUnitTest', () => {
  const unit = course.units[0];

  it('takes three questions from each lesson’s own bank', async () => {
    const w = world();
    const set = await prepareUnitTest(profile, { course, unit }, 'en', () => true, w.session);
    expect(set.questions).toHaveLength(unit.lessons.length * 3);
    expect(set.source).toBe('ai');
    const byBank = Object.values(set.origins).reduce<Record<string, number>>((acc, o) => ({ ...acc, [o.bankKey]: (acc[o.bankKey] ?? 0) + 1 }), {});
    expect(Object.values(byBank)).toEqual(unit.lessons.map(() => 3));
  });

  it('fills a lesson’s share from the built-in test when its bank cannot be written', async () => {
    const w = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'server' }); } });
    const set = await prepareUnitTest(profile, { course, unit }, 'en', () => true, w.session);
    expect(set.source).toBe('backup');
    expect(set.questions).toHaveLength(unit.lessons.length * 3);
  });
});

describe('prepareDaily', () => {
  const base = { profile, course, doneLessonIds: [] as string[], weakLessonIds: new Set<string>(), round: 0, language: 'en' as const, seed: '2026-10-08', consented: () => true };

  it('puts the weakest lessons first, then the lesson in progress, then the rest from most recent', () => {
    const [a, b, c, d] = lessons;
    expect(dailyLessons(course, [a.id, b.id, c.id], new Set()).map((l) => l.id)).toEqual([d.id, c.id, b.id, a.id]);
    expect(dailyLessons(course, [a.id, b.id, c.id], new Set([a.id])).map((l) => l.id)).toEqual([a.id, d.id, c.id, b.id]);
    expect(dailyLessons(course, [], new Set()).map((l) => l.id)).toEqual([a.id]);
  });

  it('draws a round of ten AI-written questions from what the student has learned, at most four from one lesson', async () => {
    const w = world();
    const done = [lessons[0].id, lessons[1].id, lessons[2].id];
    const set = await prepareDaily({ ...base, doneLessonIds: done }, w.session);
    expect(set.questions).toHaveLength(10);
    expect(set.source).toBe('ai');
    const perBank = Object.values(set.origins).reduce<Record<string, number>>((acc, o) => ({ ...acc, [o.bankKey]: (acc[o.bankKey] ?? 0) + 1 }), {});
    expect(Math.max(...Object.values(perBank))).toBeLessThanOrEqual(4);
    expect(Object.keys(perBank).length).toBeGreaterThan(1);
  });

  it('asks questions from weak lessons ahead of the others', async () => {
    const w = world();
    const done = [lessons[0].id, lessons[1].id, lessons[2].id];
    const weak = lessons[0].id;
    const set = await prepareDaily({ ...base, doneLessonIds: done, weakLessonIds: new Set([weak]) }, w.session);
    const fromWeak = Object.values(set.origins).filter((o) => o.bankKey === keyOf(weak)).length;
    expect(fromWeak).toBe(4);
  });

  it('puts a weak lesson first even when its saved questions have been asked before and the others’ are all new (nothing new can be written)', async () => {
    const w = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'offline' }); } });
    // More lessons than a round has room for (4 each), so who comes first decides who is asked at all.
    const done = [lessons[0].id, lessons[1].id, lessons[2].id, lessons[3].id];
    for (const id of [...done, lessons[4].id]) w.banks[keyOf(id)] = mergeBank(undefined, toBankQuestions(batchOf(8)), 1);
    const weak = lessons[0].id;
    const key = keyOf(weak);
    w.banks[key] = { ...w.banks[key], asked: Object.fromEntries(w.banks[key].questions.map((q) => [q.id, { n: 1, at: 5 }])) };
    const set = await prepareDaily({ ...base, doneLessonIds: done, weakLessonIds: new Set([weak]) }, w.session);
    expect(Object.values(set.origins).filter((o) => o.bankKey === key)).toHaveLength(4);
    expect(set.questions).toHaveLength(10);
  });

  it('falls back to the built-in daily questions, as a backup set, when nothing can be written', async () => {
    const w = world({ fetch: async () => { throw Object.assign(new Error('x'), { code: 'offline' }); } });
    const set = await prepareDaily({ ...base, doneLessonIds: [lessons[0].id] }, w.session);
    expect(set.source).toBe('backup');
    expect(set.questions.length).toBeGreaterThan(0);
    expect(set.origins).toEqual({});
  });

  it('on a path with no lessons, draws from a mixed bank across the student’s subject', async () => {
    const w = world();
    const physics: AcademicProfile = { path: 'GCE_AL', subjects: ['al-physics'] };
    const set = await prepareDaily({ ...base, profile: physics, course: undefined, doneLessonIds: [] }, w.session);
    expect(w.calls[0].scope).toEqual({ kind: 'mixed', group: 'al-physics', round: 0 });
    expect(set.questions).toHaveLength(10);
    expect(Object.values(set.origins)[0]).toMatchObject({ label: 'Mixed practice', subjectId: 'al-physics' });
  });

  it('on a path with no lessons, moves to the next subject each round', async () => {
    const w = world();
    const two: AcademicProfile = { path: 'GCE_AL', subjects: ['al-physics', 'al-chem'] };
    await prepareDaily({ ...base, profile: two, course: undefined, round: 0 }, w.session);
    await prepareDaily({ ...base, profile: two, course: undefined, round: 1 }, w.session);
    // Each round needs two batches to reach ten questions, so a subject is asked for twice before the next one.
    expect([...new Set(w.calls.map((c) => (c.scope as { group: string }).group))]).toEqual(['al-physics', 'al-chem']);
  });
});
