import { beforeEach, describe, expect, it } from '@jest/globals';

import { dayKey, earnedLedger, LEGACY_XP_KEY } from '@/lib/progress';
import { useUserStore } from '@/store/user';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';

const migrate = (state: Record<string, unknown>, version: number) => (useUserStore.persist.getOptions().migrate as (s: unknown, v: number) => Record<string, any>)(state, version);

beforeEach(() => {
  wipeLocalAccountData();
});

describe('the XP ledger', () => {
  it('adds XP to this device’s own entry as well as the total', () => {
    const { deviceId } = useUserStore.getState();
    expect(deviceId).toMatch(/^d/);
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 40, answered: 4, correct: 4, source: 'quiz' });
    useUserStore.getState().completeLesson('lesson-x', 25, 'GCE_AL');
    useUserStore.getState().grantXp(10);
    const s = useUserStore.getState();
    expect(s.totalXp).toBe(75);
    expect(s.xpLedger).toEqual({ [deviceId]: 75 });
  });

  it('adds nothing for zero XP (finishing a lesson again)', () => {
    useUserStore.getState().completeLesson('lesson-x', 25, 'GCE_AL');
    const before = useUserStore.getState().xpLedger;
    useUserStore.getState().completeLesson('lesson-x', 25, 'GCE_AL');
    expect(useUserStore.getState().xpLedger).toEqual(before);
    expect(earnedLedger({ a: 1 }, 'a', 0)).toEqual({ a: 1 });
  });

  it('is cleared with the account but the phone keeps its name', () => {
    const { deviceId } = useUserStore.getState();
    useUserStore.getState().grantXp(30);
    wipeLocalAccountData();
    expect(useUserStore.getState()).toMatchObject({ totalXp: 0, xpLedger: {}, deviceId });
  });

  it('is built from the old total when a phone upgrades, so that XP is shared "legacy" XP, never owned by one phone', () => {
    const v2 = { name: 'Amina', totalXp: 640, streak: 3, pathStats: { GCE_AL: { answered: 9, correct: 7 } }, lessonsDone: ['l1'] };
    const next = migrate(v2, 2);
    expect(next.xpLedger).toEqual({ [LEGACY_XP_KEY]: 640 });
    expect(next.deviceId).toMatch(/^d/);
    // Nothing else is touched (v2 data already had per-path stats).
    expect(next).toMatchObject({ name: 'Amina', totalXp: 640, streak: 3, pathStats: { GCE_AL: { answered: 9, correct: 7 } }, lessonsDone: ['l1'] });
    expect(migrate({ totalXp: 0 }, 2).xpLedger).toEqual({});
  });

  it('still drops the v1 per-question totals first when upgrading from v1', () => {
    const next = migrate({ totalXp: 50, questionsAnswered: 30, questionsCorrect: 20 }, 1);
    expect(next).not.toHaveProperty('questionsAnswered');
    expect(next.pathStats).toEqual({});
    expect(next.xpLedger).toEqual({ [LEGACY_XP_KEY]: 50 });
  });

  it('travels in the progress document, and only well-formed entries come back in', () => {
    const progress = storeAdapters().find((a) => a.key === 'progress')!;
    useUserStore.getState().grantXp(20);
    const doc = progress.read() as { xpLedger: Record<string, number>; totalXp: number };
    expect(doc.totalXp).toBe(20);
    expect(Object.values(doc.xpLedger)).toEqual([20]);

    progress.apply({ totalXp: 90, xpLedger: { legacy: 50, dB: 40, bad: -1, worse: 'x', ['n'.repeat(80)]: 5 } });
    expect(useUserStore.getState().xpLedger).toEqual({ legacy: 50, dB: 40 });
    expect(useUserStore.getState().totalXp).toBe(90);
  });

  it('two phones that earn apart end up with the sum on both', () => {
    const progress = storeAdapters().find((a) => a.key === 'progress')!;
    // This phone: legacy 500 plus 100 of its own. The other phone, not seen yet: legacy 500 plus 60.
    useUserStore.setState({ totalXp: 600, xpLedger: { [LEGACY_XP_KEY]: 500, [useUserStore.getState().deviceId]: 100 } });
    const theirs = { totalXp: 560, xpLedger: { [LEGACY_XP_KEY]: 500, dOther: 60 } };
    const merged = progress.merge(undefined, progress.read(), theirs);
    progress.apply(merged);
    expect(useUserStore.getState().totalXp).toBe(660);
    // The other phone merges the same two copies from its side and gets the same document.
    expect(progress.merge(undefined, theirs, progress.read())).toEqual(merged);
  });
});

describe('the per-day log, per device', () => {
  const today = () => dayKey();

  it('records each activity under this device as well as in the day’s totals', () => {
    const { deviceId } = useUserStore.getState();
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 30, answered: 3, correct: 3, source: 'quiz' });
    useUserStore.getState().completeLesson('lesson-y', 20, 'GCE_AL');
    const day = useUserStore.getState().daily[today()];
    expect(day).toMatchObject({ xp: 50, questions: 3, lessons: 1, paths: { GCE_AL: { questions: 3, lessons: 1 } } });
    expect(day.by?.[deviceId]).toMatchObject({ xp: 50, questions: 3, lessons: 1, paths: { GCE_AL: { questions: 3, lessons: 1 } } });
  });

  it('is built from the old totals when a phone upgrades, as the shared legacy share of each day', () => {
    const v3 = { totalXp: 90, xpLedger: { legacy: 90 }, daily: { '2026-10-08': { xp: 40, questions: 8, lessons: 1, paths: { GCE_AL: { questions: 8, lessons: 1 } } } } };
    const next = migrate(v3, 3);
    expect(next.daily['2026-10-08']).toMatchObject({ xp: 40, questions: 8, lessons: 1, by: { legacy: { xp: 40, questions: 8, lessons: 1, paths: { GCE_AL: { questions: 8, lessons: 1 } } } } });
    // From v2 the ledger and the days are both built.
    const fromV2 = migrate({ totalXp: 40, daily: { d: { xp: 40, questions: 0, lessons: 0 } } }, 2);
    expect(fromV2.xpLedger).toEqual({ legacy: 40 });
    expect(fromV2.daily.d.by.legacy.xp).toBe(40);
    // A day that already has a breakdown is left alone.
    expect(migrate({ daily: { d: { xp: 5, questions: 0, lessons: 0, by: { x: { xp: 5, questions: 0, lessons: 0 } } } } }, 3).daily.d.by).toEqual({ x: { xp: 5, questions: 0, lessons: 0 } });
  });

  it('two phones active on the same day both count after they sync', () => {
    const progress = storeAdapters().find((a) => a.key === 'progress')!;
    const { deviceId } = useUserStore.getState();
    const day = today();
    useUserStore.setState({ daily: { [day]: { xp: 30, questions: 6, lessons: 0, by: { legacy: { xp: 10, questions: 2, lessons: 0 }, [deviceId]: { xp: 20, questions: 4, lessons: 0 } } } } });
    const theirs = { daily: { [day]: { xp: 25, questions: 5, lessons: 1, by: { legacy: { xp: 10, questions: 2, lessons: 0 }, dOther: { xp: 15, questions: 3, lessons: 1 } } } } };
    progress.apply(progress.merge(undefined, progress.read(), theirs));
    expect(useUserStore.getState().daily[day]).toMatchObject({ xp: 45, questions: 9, lessons: 1 });
  });
});
