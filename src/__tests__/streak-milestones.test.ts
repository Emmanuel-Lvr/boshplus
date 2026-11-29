import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { milestoneCopy, milestonePose, milestoneTheme, milestoneTier } from '@/data/streak-milestones';
import { streakPoses } from '@/assets';
import { addDays, dayKey } from '@/lib/progress';
import { claimMilestone, dueMilestone, isStreakMilestone, mergeMilestoneRecords, runStartOf, type MilestoneRecord } from '@/lib/streak-milestones';
import { useUserStore } from '@/store/user';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';
import { mergeProgress } from '@/sync/merge';

const START = new Date(2026, 0, 1, 12, 0, 0);
const onDay = (n: number) => jest.setSystemTime(new Date(START.getFullYear(), START.getMonth(), START.getDate() + n, 12, 0, 0));
const study = () => useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 10, answered: 1, correct: 1, source: 'quiz' });
/** Studies once on day `n` and, like the reward screen, shows (claims) any milestone that comes due. */
const studyAndShow = (n: number) => {
  onDay(n);
  const reward = study();
  if (reward.milestone) expect(useUserStore.getState().claimStreakMilestone(reward.milestone)).toBe(true);
  return reward;
};

beforeEach(() => {
  jest.useFakeTimers();
  onDay(0);
  wipeLocalAccountData();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the milestone rule', () => {
  it('is every multiple of five, for ever', () => {
    const table: [number, boolean][] = [[0, false], [1, false], [4, false], [5, true], [6, false], [9, false], [10, true], [14, false], [15, true], [20, true], [25, true], [50, true], [100, true], [101, false], [1005, true]];
    for (const [days, yes] of table) expect([days, isStreakMilestone(days)]).toEqual([days, yes]);
  });

  it('names a run by the day it started', () => {
    expect(runStartOf(1, '2026-03-10')).toBe('2026-03-10');
    expect(runStartOf(5, '2026-03-10')).toBe('2026-03-06');
    expect(runStartOf(5, '2026-03-02')).toBe('2026-02-26');
  });
});

describe('celebrating as the streak grows, day by day', () => {
  it('celebrates 5, 10, 15, 20, 25, 30, 50 and 100 days once each, and nothing in between', () => {
    const celebrated: number[] = [];
    for (let day = 0; day < 100; day++) {
      const reward = studyAndShow(day);
      expect(reward.streak).toBe(day + 1);
      if (reward.milestone) celebrated.push(reward.milestone.days);
    }
    expect(celebrated).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 5));
    for (const m of [5, 10, 15, 25, 30, 50, 100]) expect(celebrated.filter((d) => d === m)).toHaveLength(1);
  });

  it('goes from 4 to 5 with exactly one celebration, however many sessions that day', () => {
    for (let day = 0; day < 4; day++) expect(studyAndShow(day).milestone).toBeNull();
    const first = studyAndShow(4);
    expect(first.milestone).toEqual({ days: 5, runStart: dayKey(new Date(2026, 0, 1)) });
    // More sessions the same day keep the streak at 5 and celebrate nothing more.
    for (let i = 0; i < 3; i++) {
      const again = study();
      expect(again.streak).toBe(5);
      expect(again.milestone).toBeNull();
    }
  });

  it('keeps a milestone that was never shown (the student left before the reward) for a later session that day', () => {
    for (let day = 0; day < 4; day++) studyAndShow(day);
    onDay(4);
    expect(study().milestone?.days).toBe(5); // not claimed: the app was closed on the way to the reward
    expect(study().milestone?.days).toBe(5);
    // …but not the next day: a milestone that has passed is not brought back late.
    onDay(5);
    expect(study().milestone).toBeNull();
  });

  it('a reset never awards an old milestone, and a rebuilt streak is celebrated afresh', () => {
    for (let day = 0; day < 10; day++) studyAndShow(day); // 10 days, both milestones shown
    // Two days missed: the streak starts again at 1.
    const restart = studyAndShow(12);
    expect(restart.streak).toBe(1);
    expect(restart.milestone).toBeNull();
    const rebuilt = [13, 14, 15, 16].map((d) => studyAndShow(d));
    expect(rebuilt.map((r) => r.streak)).toEqual([2, 3, 4, 5]);
    expect(rebuilt[3].milestone?.days).toBe(5);
  });

  it('remembers what was shown across restarts (the record is saved with the rest of the progress)', () => {
    for (let day = 0; day < 5; day++) studyAndShow(day);
    const persist = (useUserStore as unknown as { persist: { getOptions: () => { partialize: (s: unknown) => Record<string, unknown> } } }).persist;
    const saved = persist.getOptions().partialize(useUserStore.getState());
    expect(saved.streakMilestone).toEqual({ runStart: '2026-01-01', days: 5 });
    // A "restart": the saved state comes back and the student studies again the same day.
    useUserStore.setState({ ...(saved as object), lastReward: null });
    expect(study().milestone).toBeNull();
  });
});

describe('two phones and slow sync', () => {
  const run = '2026-01-01';
  it('the newer run wins, the higher milestone within a run, whichever side is first', () => {
    const a: MilestoneRecord = { runStart: run, days: 10 };
    const b: MilestoneRecord = { runStart: run, days: 5 };
    const newer: MilestoneRecord = { runStart: '2026-02-01', days: 5 };
    expect(mergeMilestoneRecords(a, b)).toEqual(a);
    expect(mergeMilestoneRecords(b, a)).toEqual(a);
    expect(mergeMilestoneRecords(a, newer)).toEqual(newer);
    expect(mergeMilestoneRecords(newer, a)).toEqual(newer);
    expect(mergeMilestoneRecords(null, b)).toEqual(b);
    expect(mergeMilestoneRecords({ runStart: 'soon', days: 7 }, undefined)).toBeNull();
  });

  it('a record never moves backwards', () => {
    expect(claimMilestone({ runStart: run, days: 10 }, { runStart: run, days: 5 })).toEqual({ runStart: run, days: 10 });
    expect(claimMilestone({ runStart: '2026-02-01', days: 5 }, { runStart: run, days: 10 })).toEqual({ runStart: '2026-02-01', days: 5 });
  });

  it('a milestone the other phone already showed is not shown here, even when the sync arrives late', () => {
    for (let day = 0; day < 4; day++) studyAndShow(day);
    // The other phone celebrated day 5 of this run; its progress document arrives before this phone studies.
    const progress = storeAdapters().find((x) => x.key === 'progress')!;
    const remote = { ...progress.read(), streakMilestone: { runStart: run, days: 5 } };
    progress.apply(mergeProgress(progress.read(), remote));
    onDay(4);
    expect(study().milestone).toBeNull();
  });

  it('arriving after the reward was opened, the claim fails, so the pop-up is not shown twice', () => {
    for (let day = 0; day < 4; day++) studyAndShow(day);
    onDay(4);
    const reward = study();
    expect(reward.milestone?.days).toBe(5);
    // Synced in between the session ending and the celebration opening.
    useUserStore.setState({ streakMilestone: { runStart: run, days: 5 } });
    expect(useUserStore.getState().claimStreakMilestone(reward.milestone!)).toBe(false);
  });

  it('an older app (no record in the account) never wipes this phone’s record', () => {
    useUserStore.setState({ streakMilestone: { runStart: run, days: 10 } });
    const progress = storeAdapters().find((x) => x.key === 'progress')!;
    const { streakMilestone: _gone, ...old } = progress.read();
    progress.apply(old);
    expect(useUserStore.getState().streakMilestone).toEqual({ runStart: run, days: 10 });
  });

  it('a stale record from an earlier run does not hide this run’s milestone', () => {
    expect(dueMilestone(5, addDays(run, 30), { runStart: run, days: 10 })).toEqual({ days: 5, runStart: addDays(run, 26) });
  });
});

describe('every milestone has a celebration', () => {
  it('has its own colours for 5 to 30 days, then goes round again, with gold every hundred', () => {
    const keys = [5, 10, 15, 20, 25, 30].map((d) => milestoneTheme(d).key);
    expect(new Set(keys).size).toBe(6);
    expect(milestoneTheme(35).key).toBe(milestoneTheme(5).key);
    expect(milestoneTheme(60).key).toBe(milestoneTheme(30).key);
    expect(milestoneTheme(100).key).toBe('century');
    expect(milestoneTheme(300).key).toBe('century');
  });

  it('gives each milestone the next of the twelve poses, then starts again, never the same twice in a row', () => {
    expect(streakPoses).toHaveLength(12);
    const labels = Array.from({ length: 30 }, (_, i) => milestonePose((i + 1) * 5).label);
    expect(labels.slice(0, 12)).toEqual(streakPoses.map((p) => p.label));
    expect(labels[12]).toBe(labels[0]); // 65 days: back to the first
    expect(milestonePose(5).label).toBe('Ollie cheering with his wings up');
    expect(milestonePose(60).label).toBe('Ollie wearing a crown and cape');
    for (let i = 1; i < labels.length; i++) expect(labels[i]).not.toBe(labels[i - 1]);
  });

  it('gets bigger as the streak grows', () => {
    const confetti = [5, 10, 15, 20, 25, 30, 50, 100].map((d) => milestoneTier(d).confetti);
    expect([...confetti].sort((x, y) => x - y)).toEqual(confetti);
    expect(milestoneTier(5).fanfare).toBe(false);
    expect(milestoneTier(30).fanfare).toBe(true);
  });

  it('has the words from the designs, and words for every later milestone', () => {
    expect(milestoneCopy(5)).toEqual({ headline: 'Amazing!', title: "You’ve reached a 5-day streak!" });
    expect(milestoneCopy(10)).toEqual({ headline: 'Incredible!', title: '10 days of consistency!' });
    expect(milestoneCopy(15)).toEqual({ headline: "You’re on fire!", title: '15 days in a row!' });
    expect(milestoneCopy(20)).toEqual({ headline: 'Unstoppable!', title: '20 days of dedication!' });
    expect(milestoneCopy(25)).toEqual({ headline: 'Legendary!', title: "You’ve reached 25 days!" });
    expect(milestoneCopy(30)).toEqual({ headline: '30 days strong!', title: "You’re building a powerful habit!" });
    for (let d = 35; d <= 1000; d += 5) {
      const copy = milestoneCopy(d);
      expect(copy.headline.length).toBeGreaterThan(0);
      expect(copy.title).toContain(String(d));
      expect(milestonePose(d).source).toBeTruthy();
    }
  });
});
