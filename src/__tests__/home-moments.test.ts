import { describe, expect, it } from '@jest/globals';

import { MOMENT_LENGTH, NO_MOMENTS, NO_MOMENTS_SEEN, momentsFor, planMoments, seenAfter, type HomeNow, type MomentsSeen } from '@/lib/home-moments';

const quests = (done: Record<string, boolean>, labels: Record<string, string> = {}) =>
  Object.entries(done).map(([id, d]) => ({ id, done: d, label: labels[id] ?? 'Start' }));

const now = (over: Partial<HomeNow> = {}): HomeNow => ({
  today: '2026-12-01',
  safe: false,
  streak: 6,
  quests: quests({ lesson: false, questions: false, minutes: false }, { minutes: '0 / 15' }),
  xp: 0,
  dayDone: false,
  level: 7,
  examDays: 42,
  ...over,
});

/** What Home saw this morning: nothing done yet. */
const morning = (): MomentsSeen => seenAfter({ ...NO_MOMENTS_SEEN, level: 7, weekOn: '2026-12-01' }, now());

describe('Home moments', () => {
  it('only takes note the very first time, so nothing is celebrated that did not just happen', () => {
    const first = now({ safe: true, xp: 40, quests: quests({ lesson: true, questions: true, minutes: true }), dayDone: true, level: 9 });
    expect(momentsFor(NO_MOMENTS_SEEN, first)).toEqual(NO_MOMENTS);
    const seen = seenAfter(NO_MOMENTS_SEEN, first);
    expect(seen.level).toBe(9);
    expect(seen.weekOn).toBe('2026-12-01');
    expect(momentsFor(seen, first)).toEqual({ ...NO_MOMENTS, xpFrom: 40 });
  });

  it('plays quests that turned done, with the chip they had and the XP to count up from', () => {
    const seen = seenAfter(morning(), now({ xp: 10, quests: quests({ lesson: true, questions: false, minutes: false }, { questions: 'Start', minutes: '5 / 15' }) }));
    const later = now({ xp: 40, safe: true, quests: quests({ lesson: true, questions: false, minutes: true }) });
    const m = momentsFor(seen, later);
    expect(m.quests).toEqual([{ id: 'minutes', from: '5 / 15' }]);
    expect(m.xpFrom).toBe(10);
  });

  it('lights the streak once a day, when today becomes safe', () => {
    const m = momentsFor(morning(), now({ safe: true, streak: 7 }));
    expect(m.streak).toBe(true);
    const after = seenAfter(morning(), now({ safe: true, streak: 7 }));
    expect(momentsFor(after, now({ safe: true, streak: 7 })).streak).toBe(false);
    // A new day starts unlit again.
    expect(momentsFor(after, now({ today: '2026-12-02', safe: true, streak: 8 })).streak).toBe(true);
    // No streak, nothing to light.
    expect(momentsFor(morning(), now({ safe: true, streak: 0 })).streak).toBe(false);
  });

  it('turns the card over once when the day is done', () => {
    const done = now({ dayDone: true, quests: quests({ lesson: true, questions: true, minutes: true }) });
    expect(momentsFor(morning(), done).dayDone).toBe(true);
    expect(momentsFor(seenAfter(morning(), done), done).dayDone).toBe(false);
  });

  it('levels up only when the level went up', () => {
    expect(momentsFor(morning(), now({ level: 8 })).level).toEqual({ from: 7, to: 8 });
    expect(momentsFor(morning(), now({ level: 7 })).level).toBeNull();
    // Another account on the phone with a lower level: no moment.
    expect(momentsFor(morning(), now({ level: 3 })).level).toBeNull();
  });

  it('tears a page off only when the countdown went down by itself', () => {
    expect(momentsFor(morning(), now({ examDays: 41 })).exam).toEqual({ from: 42, to: 41 });
    expect(momentsFor(morning(), now({ examDays: 42 })).exam).toBeNull();
    // A later exam date, a much closer new date, exam day itself, or no exam: no page.
    expect(momentsFor(morning(), now({ examDays: 60 })).exam).toBeNull();
    expect(momentsFor(morning(), now({ examDays: 5 })).exam).toBeNull();
    expect(momentsFor(morning(), now({ examDays: 0 })).exam).toBeNull();
    expect(momentsFor(morning(), now({ examDays: null })).exam).toBeNull();
  });

  it('lights This Week once a day', () => {
    expect(momentsFor(morning(), now()).week).toBe(false);
    expect(momentsFor(morning(), now({ today: '2026-12-02' })).week).toBe(true);
  });

  it('plans the moments one after another, in a set order', () => {
    const m = { ...NO_MOMENTS, exam: { from: 42, to: 41 }, quests: [{ id: 'lesson', from: 'Start' }], streak: true, dayDone: true, level: { from: 7, to: 8 } };
    const plan = planMoments(m, 400);
    expect(plan.exam).toBe(400);
    expect(plan.quests).toBe(400 + MOMENT_LENGTH.exam);
    expect(plan.streak).toBe(plan.quests! + MOMENT_LENGTH.quests);
    expect(plan.dayDone).toBe(plan.streak! + MOMENT_LENGTH.streak);
    expect(plan.level).toBe(plan.dayDone! + MOMENT_LENGTH.dayDone);
    expect(planMoments({ ...NO_MOMENTS, streak: true }, 400)).toEqual({ exam: null, quests: null, streak: 400, dayDone: null, level: null });
  });
});
