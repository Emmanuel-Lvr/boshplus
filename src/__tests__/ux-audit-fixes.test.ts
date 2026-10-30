import { describe, expect, it } from '@jest/globals';

import { streakCopy } from '@/data/feedback';
import { journeyPercent, journeySteps, upcomingSessions, type JourneyAnswers } from '@/data/onboarding';
import { weekActivity } from '@/data/profile';

describe('the onboarding progress bar', () => {
  /** Walks one student's answers in order and reads the bar at each step, as they would see it. */
  const walk = (final: JourneyAnswers) => {
    const seen: number[] = [];
    let a: JourneyAnswers = { family: null, level: null, status: null };
    seen.push(journeyPercent('path', a));
    a = { ...a, family: final.family };
    seen.push(journeyPercent('path', a)); // the same screen, right after picking
    for (const step of journeySteps(final).slice(1)) {
      if (step === 'status' || step === 'target' || step === 'subjects' || step === 'year') a = { ...a, level: final.level };
      if (step === 'target' || step === 'subjects') a = { ...a, status: final.status };
      seen.push(journeyPercent(step, a));
      a = { ...a, level: final.level, status: step === 'status' ? final.status : a.status };
      seen.push(journeyPercent(step, a)); // after answering on that screen
    }
    return seen;
  };

  it('never goes backwards, whatever the student picks', () => {
    const students: JourneyAnswers[] = [
      { family: 'gce', level: 'a', status: 'preparing' },
      { family: 'gce', level: 'a', status: 'completed' },
      { family: 'gce', level: 'o', status: null },
      { family: 'hnd', level: null, status: null },
      { family: 'bts', level: null, status: null },
    ];
    for (const s of students) {
      const seen = walk(s);
      for (let i = 1; i < seen.length; i++) expect([s, i, seen[i] >= seen[i - 1]]).toEqual([s, i, true]);
      expect(seen[seen.length - 1]).toBeLessThan(100); // account creation still to come
    }
  });

  it('does not drop when GCE, then A Level, is picked (the bug seen on the phone)', () => {
    const before = journeyPercent('path', { family: null, level: null, status: null });
    expect(journeyPercent('path', { family: 'gce', level: null, status: null })).toBe(before);
    const level = journeyPercent('level', { family: 'gce', level: null, status: null });
    expect(journeyPercent('level', { family: 'gce', level: 'a', status: null })).toBeGreaterThanOrEqual(level);
  });
});

describe('exam targets in the academic profile', () => {
  const now = new Date(2026, 9, 17);

  it('offers only the GCE sittings (May to July), like onboarding', () => {
    const labels = upcomingSessions('GCE_AL', undefined, now).map((s) => s.label);
    expect(labels).toEqual(['May 27', 'Jun 27', 'Jul 27', 'May 28', 'Jun 28', 'Jul 28']);
  });

  it('offers any month for HND and BTS, a year ahead', () => {
    const list = upcomingSessions('HND', undefined, now);
    expect(list).toHaveLength(12);
    expect(list[0]).toEqual({ iso: '2026-11-01', label: 'Nov 26' });
  });

  it('keeps a saved target in the list, so it always shows as picked', () => {
    expect(upcomingSessions('GCE_AL', '2027-06-01', now).filter((s) => s.iso === '2027-06-01')).toHaveLength(1);
    expect(upcomingSessions('GCE_AL', '2030-06-01', now)[0]).toEqual({ iso: '2030-06-01', label: 'Jun 30' });
  });
});

describe('the weekly chart', () => {
  it('gives every day its real XP, so an empty past day can be drawn as empty', () => {
    const saturday = new Date(2026, 9, 17, 12);
    const week = weekActivity({ '2026-10-17': { xp: 90, questions: 6, lessons: 1 }, '2026-10-14': { xp: 20, questions: 2, lessons: 0 } }, saturday);
    expect(week.days.map((d) => d.xp)).toEqual([0, 0, 20, 0, 0, 90, 0]);
    expect(week.days[5].today).toBe(true);
    expect(week.days[6].future).toBe(true);
  });
});

describe('the streak card on the reward screen', () => {
  it('counts towards the same every-five-days milestones as the celebration', () => {
    expect(streakCopy(1, true)).toMatchObject({ reached: 0, next: 5 });
    expect(streakCopy(4, true)).toMatchObject({ reached: 0, next: 5, pct: 80 });
    expect(streakCopy(5, true)).toMatchObject({ reached: 5, next: 10, pct: 0 });
    expect(streakCopy(23, true)).toMatchObject({ reached: 20, next: 25, pct: 60 });
  });
});
