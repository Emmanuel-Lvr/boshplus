import { describe, expect, it } from '@jest/globals';

import { planRoomAlerts, ROOM_ALERT_PREFIX } from '@/rooms/alerts';

const S = { focusSec: 1500, breakSec: 300, rounds: 4 };
const START = 1_000_000_000_000;
const at = (sec: number) => START + sec * 1000;

describe('the alerts planned for a running room', () => {
  it('has nothing while the timer waits', () => {
    expect(planRoomAlerts(S, null, START)).toEqual([]);
  });

  it('plans every change of phase: break after each focus block but the last, focus after each break, and the end', () => {
    const plan = planRoomAlerts(S, START, START);
    expect(plan.map((a) => [a.atMs - START, a.title])).toEqual([
      [1500_000, 'Break time'],
      [1800_000, 'Back to focus'],
      [3300_000, 'Break time'],
      [3600_000, 'Back to focus'],
      [5100_000, 'Break time'],
      [5400_000, 'Back to focus'],
      [6900_000, 'Session finished'],
    ]);
    expect(plan[0].body).toContain('5 minutes');
    expect(plan[1].body).toBe('Round 2 of 4 starts now.');
    expect(plan[6].body).toContain('4 rounds');
  });

  it('leaves out what has already passed, and anything due this very second', () => {
    expect(planRoomAlerts(S, START, at(1700)).map((a) => a.title)).toEqual(['Back to focus', 'Break time', 'Back to focus', 'Break time', 'Back to focus', 'Session finished']);
    expect(planRoomAlerts(S, START, at(1500) - 500)).toHaveLength(6);
    expect(planRoomAlerts(S, START, at(6900))).toEqual([]);
    expect(planRoomAlerts(S, START, at(99999))).toEqual([]);
  });

  it('gives each alert an id that is the same for the same run, and different for another run of the timer', () => {
    const a = planRoomAlerts(S, START, START);
    expect(a.every((x) => x.id.startsWith(ROOM_ALERT_PREFIX))).toBe(true);
    expect(new Set(a.map((x) => x.id)).size).toBe(a.length);
    expect(planRoomAlerts(S, START, START).map((x) => x.id)).toEqual(a.map((x) => x.id));
    expect(planRoomAlerts(S, START + 5000, START).map((x) => x.id)).not.toEqual(a.map((x) => x.id));
  });

  it('plans just the end for a single round', () => {
    const one = planRoomAlerts({ focusSec: 900, breakSec: 300, rounds: 1 }, START, START);
    expect(one.map((a) => a.title)).toEqual(['Session finished']);
    expect(one[0].body).toContain('1 round of focus');
  });
});
