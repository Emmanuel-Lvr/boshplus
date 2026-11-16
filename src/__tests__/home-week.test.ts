import { describe, expect, it } from '@jest/globals';

import { barHeights, flameCount, weekBars, weekFlames } from '@/lib/home-week';

// 2026-11-05 is a Thursday: the week is Monday 2 to Sunday 8 November.
const THURSDAY = '2026-11-05';

describe('weekFlames', () => {
  it('lights a flame for each day with some study, rings today, and leaves coming days empty', () => {
    const week = weekFlames(THURSDAY, { '2026-11-02': { xp: 30 }, '2026-11-03': { questions: 4 }, '2026-11-04': { lessons: 1 } });
    expect(week.map((d) => d.state)).toEqual(['done', 'done', 'done', 'today', 'future', 'future', 'future']);
    expect(week[0].day).toBe('2026-11-02');
    expect(flameCount(week)).toBe(3);
  });

  it('counts today as a flame once something was done today', () => {
    const week = weekFlames(THURSDAY, { [THURSDAY]: { xp: 10 } });
    expect(week[3].state).toBe('done');
  });

  it('shows a day a streak freeze covered, and a missed day as missed', () => {
    const week = weekFlames(THURSDAY, { '2026-11-02': { xp: 30 } }, ['2026-11-03']);
    expect(week[1].state).toBe('frozen');
    expect(week[2].state).toBe('missed');
  });

  it('does not count a day whose log is all zeros', () => {
    expect(weekFlames(THURSDAY, { '2026-11-02': { xp: 0, questions: 0, lessons: 0 } })[0].state).toBe('missed');
  });

  it('starts the week on Monday even when today is Sunday', () => {
    const week = weekFlames('2026-11-08', {});
    expect(week[0].day).toBe('2026-11-02');
    expect(week[6].state).toBe('today');
  });
});

describe('weekBars and barHeights', () => {
  it('lists the minutes of each day of the week, with coming days empty', () => {
    const bars = weekBars(THURSDAY, { '2026-11-02': 30, '2026-11-03': 20, '2026-11-04': 25, [THURSDAY]: 25, '2026-11-06': 99 });
    expect(bars.map((b) => b.minutes)).toEqual([30, 20, 25, 25, 0, 0, 0]);
    expect(bars[3].isToday).toBe(true);
    expect(bars[4].future).toBe(true);
  });

  it('draws heights in proportion with a stub for empty days, so the chart never disagrees with the minutes', () => {
    const bars = weekBars(THURSDAY, { '2026-11-02': 30, '2026-11-03': 15 });
    expect(barHeights(bars)).toEqual([48, 24, 8, 8, 8, 8, 8]);
  });

  it('scales to the biggest day when it is over 30 minutes', () => {
    const bars = weekBars(THURSDAY, { '2026-11-02': 60, '2026-11-03': 30 });
    expect(barHeights(bars).slice(0, 2)).toEqual([48, 24]);
  });
});
