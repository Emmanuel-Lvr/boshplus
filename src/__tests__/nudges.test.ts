import { beforeEach, describe, expect, it } from '@jest/globals';

import { addDays, dayKey } from '@/lib/progress';
import { readNudgeContext } from '@/lib/nudge-context';
import { chooseNudge, COOLDOWN_MS, DAILY_CAP, endOfDay, MIN_GAP_MS, type NudgeContext, type NudgeHistory } from '@/lib/nudges';
import { getSamplePapers } from '@/data/past-questions';
import { nudgeHistory, useOllieStore } from '@/store/ollie';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useUserStore } from '@/store/user';

const HOUR = 3_600_000;
const NOW = new Date(2026, 9, 7, 16, 0, 0).getTime();
const quiet: NudgeContext = { streak: 0, activeToday: false, mistakeCount: 0 };
const fresh: NudgeHistory = { lastShown: {}, snoozedUntil: {}, shownToday: 0, lastAnyAt: 0 };
const afterWelcome: NudgeHistory = { ...fresh, lastShown: { welcome: NOW - 5 * HOUR }, lastAnyAt: NOW - 5 * HOUR };

describe('chooseNudge', () => {
  it('says hello once, first of all', () => {
    expect(chooseNudge(quiet, fresh, NOW)).toMatchObject({ id: 'welcome', action: { type: 'tutor' } });
    expect(chooseNudge(quiet, afterWelcome, NOW)).toBeNull();
  });

  it('has nothing to say when there is nothing useful: no generic chatter', () => {
    expect(chooseNudge(quiet, afterWelcome, NOW + 10 * HOUR)).toBeNull();
  });

  it('warns about a streak only while it is alive and nothing was done today, and sends the student to quick questions', () => {
    expect(chooseNudge({ ...quiet, streak: 6 }, afterWelcome, NOW)).toMatchObject({ id: 'streak', vars: { days: 6 }, action: { type: 'route', href: '/quiz' } });
    expect(chooseNudge({ ...quiet, streak: 6, activeToday: true }, afterWelcome, NOW)).toBeNull();
    expect(chooseNudge({ ...quiet, streak: 0 }, afterWelcome, NOW)).toBeNull();
  });

  it('offers to coach the student on mistakes, in the singular or the plural, with the tutor prompt', () => {
    expect(chooseNudge({ ...quiet, mistakeCount: 1, mistakesPrompt: 'help' }, afterWelcome, NOW)).toMatchObject({ id: 'mistakes', textKey: 'ollie.mistake', action: { type: 'tutor', prompt: 'help' } });
    expect(chooseNudge({ ...quiet, mistakeCount: 4 }, afterWelcome, NOW)).toMatchObject({ textKey: 'ollie.mistakes', vars: { count: 4 } });
  });

  it('suggests the next lesson with a preview prompt', () => {
    const lesson = { title: 'Completing the square', prompt: 'preview it' };
    expect(chooseNudge({ ...quiet, lesson }, afterWelcome, NOW)).toMatchObject({ id: 'lesson', vars: { title: 'Completing the square' }, action: { type: 'tutor', prompt: 'preview it' } });
  });

  it('puts the streak first, then mistakes, then the lesson', () => {
    const everything: NudgeContext = { streak: 3, activeToday: false, mistakeCount: 2, lesson: { title: 'L', prompt: 'p' } };
    expect(chooseNudge(everything, afterWelcome, NOW)?.id).toBe('streak');
    const seen = (id: 'streak' | 'mistakes') => ({ ...afterWelcome, lastShown: { ...afterWelcome.lastShown, [id]: NOW - 1 * HOUR }, lastAnyAt: NOW - 1 * HOUR });
    expect(chooseNudge(everything, seen('streak'), NOW)?.id).toBe('mistakes');
    const both = { ...afterWelcome, lastShown: { ...afterWelcome.lastShown, streak: NOW - HOUR, mistakes: NOW - HOUR }, lastAnyAt: NOW - HOUR };
    expect(chooseNudge(everything, both, NOW)?.id).toBe('lesson');
  });

  it('does not repeat a tip before its cooldown is over', () => {
    const ctx: NudgeContext = { ...quiet, mistakeCount: 2 };
    const shown = (ago: number) => ({ ...afterWelcome, lastShown: { ...afterWelcome.lastShown, mistakes: NOW - ago }, lastAnyAt: NOW - ago });
    expect(chooseNudge(ctx, shown(COOLDOWN_MS.mistakes - 1000), NOW)).toBeNull();
    expect(chooseNudge(ctx, shown(COOLDOWN_MS.mistakes + 1000), NOW)?.id).toBe('mistakes');
  });

  it('keeps a closed tip closed until it is allowed back', () => {
    const ctx: NudgeContext = { ...quiet, mistakeCount: 2 };
    const closed = { ...afterWelcome, snoozedUntil: { mistakes: endOfDay(NOW) } };
    expect(chooseNudge(ctx, closed, endOfDay(NOW) - 1)).toBeNull();
    expect(chooseNudge(ctx, closed, endOfDay(NOW) + 1)?.id).toBe('mistakes');
  });

  it('never shows two tips close together, or more than the daily limit', () => {
    const ctx: NudgeContext = { ...quiet, mistakeCount: 2 };
    expect(chooseNudge(ctx, { ...afterWelcome, lastAnyAt: NOW - (MIN_GAP_MS - 1000) }, NOW)).toBeNull();
    expect(chooseNudge(ctx, { ...afterWelcome, lastAnyAt: NOW - (MIN_GAP_MS + 1000) }, NOW)?.id).toBe('mistakes');
    expect(chooseNudge(ctx, { ...afterWelcome, shownToday: DAILY_CAP }, NOW)).toBeNull();
  });
});

describe('the Ollie history', () => {
  beforeEach(() => {
    useOllieStore.setState({ lastShown: {}, snoozedUntil: {}, lastAnyAt: 0, day: '', count: 0 });
  });

  it('counts the tips shown today and starts again the next day', () => {
    useOllieStore.getState().markShown('welcome', NOW);
    useOllieStore.getState().markShown('streak', NOW + 2 * HOUR);
    expect(nudgeHistory(NOW + 3 * HOUR)).toMatchObject({ shownToday: 2, lastAnyAt: NOW + 2 * HOUR, lastShown: { welcome: NOW, streak: NOW + 2 * HOUR } });
    expect(nudgeHistory(NOW + 24 * HOUR).shownToday).toBe(0);
  });

  it('closes a tip for the day, and the welcome for good', () => {
    useOllieStore.getState().dismiss('mistakes', NOW);
    useOllieStore.getState().dismiss('welcome', NOW);
    const h = nudgeHistory(NOW);
    expect(h.snoozedUntil.mistakes).toBe(endOfDay(NOW));
    expect(h.snoozedUntil.welcome).toBe(Number.MAX_SAFE_INTEGER);
    expect(chooseNudge(quiet, nudgeHistory(NOW + 30 * 24 * HOUR), NOW + 30 * 24 * HOUR)).toBeNull();
  });
});

describe('readNudgeContext', () => {
  const al = getSamplePapers('GCE_AL')[0];
  const ol = getSamplePapers('GCE_OL')[0];
  const mistake = (paperId: string, questionId: string) => ({ key: `${paperId}:${questionId}`, paperId, questionId, lastPicked: 0, wrongCount: 2, addedAt: 1 });

  beforeEach(() => {
    useUserStore.setState({ streak: 0, lastActive: null, lessonsDone: [] });
    useMistakesStore.setState({ items: {} });
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
  });

  it('reads the streak, and whether the student has studied today', () => {
    const today = dayKey();
    useUserStore.setState({ streak: 5, lastActive: addDays(today, -1) });
    expect(readNudgeContext()).toMatchObject({ streak: 5, activeToday: false });
    useUserStore.setState({ streak: 6, lastActive: today });
    expect(readNudgeContext()).toMatchObject({ streak: 6, activeToday: true });
    // A missed day ends the streak.
    useUserStore.setState({ streak: 6, lastActive: addDays(today, -3) });
    expect(readNudgeContext().streak).toBe(0);
  });

  it('counts only the mistakes of the student\'s own path and writes the coaching prompt', () => {
    const q = al.questions[0];
    useMistakesStore.setState({ items: { [`${al.id}:${q.id}`]: mistake(al.id, q.id), [`${ol.id}:${ol.questions[0].id}`]: mistake(ol.id, ol.questions[0].id) } });
    const ctx = readNudgeContext();
    expect(ctx.mistakeCount).toBe(1);
    expect(ctx.mistakesPrompt).toContain(q.prompt);
  });

  it('names the lesson the student is up to', () => {
    const ctx = readNudgeContext();
    expect(ctx.lesson?.title).toBeTruthy();
    expect(ctx.lesson?.prompt).toContain(ctx.lesson!.title);
  });

  it('has no path-specific tips before the student has an academic profile', () => {
    useAcademicStore.setState({ profile: null });
    const ctx = readNudgeContext();
    expect(ctx.mistakeCount).toBe(0);
    expect(ctx.lesson).toBeUndefined();
  });
});
