import { beforeEach, describe, expect, it } from '@jest/globals';

import type { AcademicProfile } from '@/academic';
import { courseLessons, getActiveCourse } from '@/content';
import { bankKey } from '@/questions/bank';
import { LESSON_READY, MIXED_READY, NEXT_READY, prefetchQuestions, resetPrefetch, RETRY_MS, targetsFor } from '@/questions/prefetch';
import type { BankScope } from '@/questions/scope';
import type { EnsureStatus, ensureBank } from '@/questions/service';

const maths: AcademicProfile = { path: 'GCE_AL', subjects: ['al-math'] };
const course = getActiveCourse('GCE_AL', ['al-math'])!;
const lessons = courseLessons(course);

function recorder(status: EnsureStatus | ((n: number) => EnsureStatus) = 'filled') {
  const calls: { scope: BankScope; need: number }[] = [];
  const ensure = (async (_p: AcademicProfile, scope: BankScope, _l: 'en' | 'fr', need: number) => {
    calls.push({ scope, need });
    return typeof status === 'function' ? status(calls.length) : status;
  }) as unknown as typeof ensureBank;
  return { calls, ensure };
}

beforeEach(() => resetPrefetch());

describe('targetsFor', () => {
  it('keeps the lesson in progress and the next one ready', () => {
    const done = [lessons[0].id, lessons[1].id];
    expect(targetsFor(maths, course, done)).toEqual([
      { scope: { kind: 'lesson', id: lessons[2].id }, need: LESSON_READY },
      { scope: { kind: 'lesson', id: lessons[3].id }, need: NEXT_READY },
    ]);
  });

  it('starts with the first lesson for a new student, and has nothing to do once the course is finished', () => {
    expect(targetsFor(maths, course, [])[0].scope).toEqual({ kind: 'lesson', id: lessons[0].id });
    expect(targetsFor(maths, course, lessons.map((l) => l.id))).toEqual([]);
  });

  it('has no "next lesson" to keep ready at the last lesson', () => {
    expect(targetsFor(maths, course, lessons.slice(0, -1).map((l) => l.id))).toHaveLength(1);
  });

  it('keeps a mixed bank for the student’s subject when their path has no lessons', () => {
    expect(targetsFor({ path: 'GCE_AL', subjects: ['al-physics', 'al-chem'] }, undefined, [])).toEqual([{ scope: { kind: 'mixed', group: 'al-physics', round: 0 }, need: MIXED_READY }]);
    expect(targetsFor({ path: 'GCE_AL', subjects: [] }, undefined, [])).toEqual([]);
  });
});

describe('prefetchQuestions', () => {
  it('does nothing at all until the student has agreed to use AI, and never asks them', async () => {
    const r = recorder();
    expect(await prefetchQuestions(maths, [], 'en', () => false, { ensure: r.ensure })).toEqual([]);
    expect(r.calls).toHaveLength(0);
  });

  it('writes the lesson in progress first and then the next one, one at a time', async () => {
    const r = recorder();
    await prefetchQuestions(maths, [], 'en', () => true, { ensure: r.ensure });
    expect(r.calls.map((c) => c.need)).toEqual([LESSON_READY, NEXT_READY]);
  });

  it('stops at once when the phone is offline, rather than trying every bank', async () => {
    const r = recorder('offline');
    expect(await prefetchQuestions(maths, [], 'en', () => true, { ensure: r.ensure })).toEqual(['offline']);
    expect(r.calls).toHaveLength(1);
  });

  it('leaves a bank alone for three minutes after trying it, then tries again', async () => {
    const r = recorder('failed');
    let clock = 1_000_000;
    const deps = { ensure: r.ensure, now: () => clock };
    await prefetchQuestions(maths, [], 'en', () => true, deps);
    expect(r.calls).toHaveLength(2);
    clock += RETRY_MS - 1;
    await prefetchQuestions(maths, [], 'en', () => true, deps);
    expect(r.calls).toHaveLength(2);
    clock += 2;
    await prefetchQuestions(maths, [], 'en', () => true, deps);
    expect(r.calls).toHaveLength(4);
  });

  it('keeps a bank per language, so changing language writes a new one', async () => {
    const r = recorder();
    await prefetchQuestions(maths, [], 'en', () => true, { ensure: r.ensure });
    await prefetchQuestions(maths, [], 'fr', () => true, { ensure: r.ensure });
    expect(r.calls).toHaveLength(4);
    expect(bankKey('GCE_AL', 'fr', r.calls[2].scope)).not.toBe(bankKey('GCE_AL', 'en', r.calls[2].scope));
  });
});
