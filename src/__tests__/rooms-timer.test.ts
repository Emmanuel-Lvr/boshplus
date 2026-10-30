import { describe, expect, it } from '@jest/globals';

import { blockStartMs, clock, clockOffset, timerAt, totalSec } from '@/rooms/timer';
import { lengthText, prettyCode } from '@/rooms/format';

const S = { focusSec: 1500, breakSec: 300, rounds: 4 };
const START = 1_000_000_000_000;

describe('the room timer', () => {
  it('lasts the focus blocks and the breaks between them, with no break after the last round', () => {
    expect(totalSec(S)).toBe(4 * 1500 + 3 * 300);
    expect(totalSec({ focusSec: 900, breakSec: 300, rounds: 1 })).toBe(900);
  });

  it('waits until the owner starts it', () => {
    expect(timerAt(S, null, START)).toEqual({ phase: 'waiting', remainingSec: 0, lengthSec: 0, round: 1, blocksDone: 0 });
  });

  it('counts down a focus block, then a break, then the next focus block', () => {
    expect(timerAt(S, START, START)).toEqual({ phase: 'focus', remainingSec: 1500, lengthSec: 1500, round: 1, blocksDone: 0 });
    expect(timerAt(S, START, START + 600_000)).toMatchObject({ phase: 'focus', remainingSec: 900, round: 1 });
    expect(timerAt(S, START, START + 1_499_500)).toMatchObject({ phase: 'focus', remainingSec: 1 });
    expect(timerAt(S, START, START + 1_500_000)).toEqual({ phase: 'break', remainingSec: 300, lengthSec: 300, round: 1, blocksDone: 1 });
    expect(timerAt(S, START, START + 1_800_000)).toEqual({ phase: 'focus', remainingSec: 1500, lengthSec: 1500, round: 2, blocksDone: 1 });
  });

  it('ends after the last focus block', () => {
    const end = START + totalSec(S) * 1000;
    expect(timerAt(S, START, end - 1000)).toMatchObject({ phase: 'focus', round: 4, remainingSec: 1 });
    expect(timerAt(S, START, end)).toEqual({ phase: 'done', remainingSec: 0, lengthSec: 0, round: 4, blocksDone: 4 });
    expect(timerAt(S, START, end + 86_400_000).phase).toBe('done');
  });

  it('does not run backwards when this phone\'s clock is a little behind the start', () => {
    expect(timerAt(S, START, START - 5000)).toMatchObject({ phase: 'focus', remainingSec: 1500, round: 1 });
  });

  it('finds when each focus block began', () => {
    expect(blockStartMs(S, START, 0)).toBe(START);
    expect(blockStartMs(S, START, 2)).toBe(START + 2 * 1800 * 1000);
  });

  it('agrees for every phone given the same server time, whatever their own clocks say', () => {
    const server = START + 700_000;
    // A phone 40 s fast and one 2 minutes slow both end up at the server's moment.
    const fast = clockOffset(server, server + 40_000, server + 40_400);
    const slow = clockOffset(server, server - 120_000, server - 119_600);
    expect(timerAt(S, START, server + 40_000 + fast)).toEqual(timerAt(S, START, server - 120_000 + slow));
    // The answer is taken to be stamped half way through the round trip.
    expect(clockOffset(1000, 0, 200)).toBe(900);
  });

  it('writes the clock as mm:ss, and h:mm:ss from an hour', () => {
    expect(clock(0)).toBe('00:00');
    expect(clock(65)).toBe('01:05');
    expect(clock(1500)).toBe('25:00');
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(-3)).toBe('00:00');
  });

  it('writes lengths and codes the way a student reads them', () => {
    expect(lengthText(1500)).toBe('25 min');
    expect(lengthText(3600)).toBe('1 h');
    expect(lengthText(6900)).toBe('1 h 55 min');
    expect(prettyCode('K7M3QP')).toBe('K7M 3QP');
    expect(prettyCode('SOLO')).toBe('SOLO');
  });
});
