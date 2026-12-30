import { describe, expect, it } from '@jest/globals';

import { AVATARS } from '@/avatars';
import { studentPicture } from '@/components/room/students';
import type { RoomMember } from '@/rooms/api';
import { comingOf, deskKeys, deskSpots, nextDesks, progressOf, skyAt, stretchStartMs, windowClock, type Sky } from '@/rooms/scene';
import { timerAt } from '@/rooms/timer';

const member = (name: string, over: Partial<RoomMember> = {}): RoomMember => ({ name, level: 1, here: true, you: false, owner: false, cheer: null, cheerAt: null, ...over });

describe('the sky in the window', () => {
  /** What one sees through the layers: night over dusk and gold, dawn over all of it. */
  const seen = (s: Sky) => [(1 - s.dawn) * s.night, s.dawn, (1 - s.dawn) * (1 - s.night) * s.dusk].map((n) => Math.round(n * 10) / 10);

  it('never jumps: every small step of the timer is a small step of the sky, from focus into the break and on', () => {
    for (const dark of [false, true]) {
      for (const phase of ['focus', 'break'] as const) {
        for (let i = 0; i < 300; i += 1) {
          const [a, b] = [skyAt(phase, i / 300, dark), skyAt(phase, (i + 1) / 300, dark)];
          seen(a).forEach((v, k) => expect(Math.abs(v - seen(b)[k])).toBeLessThanOrEqual(0.11));
          expect(Math.abs(a.shade - b.shade)).toBeLessThan(0.03);
          expect(Math.abs(a.ridge - b.ridge)).toBeLessThan(0.06);
        }
      }
      const [end, start] = [skyAt('focus', 1, dark), skyAt('break', 0, dark)];
      expect(seen(end)).toEqual(seen(start));
      expect(end.ridge).toBeCloseTo(start.ridge);
      expect(end.shade).toBeCloseTo(start.shade);
    }
  });

  it('gets darker in focus, with more lamp light, and light again after the break', () => {
    expect(skyAt('focus', 0, false).shade).toBe(0);
    expect(skyAt('focus', 1, false).shade).toBeGreaterThan(0.5);
    expect(skyAt('focus', 1, false).light).toBeGreaterThan(skyAt('focus', 0, false).light);
    expect(skyAt('break', 1, false).shade).toBeLessThan(0.1);
  });

  it('keeps every value where it can be drawn, whatever the progress', () => {
    for (const p of [-1, 0, 0.3, 0.5, 1, 7]) for (const phase of ['waiting', 'focus', 'break', 'done'] as const) for (const dark of [true, false]) {
      const { arm, moon: _, ...layers } = skyAt(phase, p, dark);
      expect(Math.abs(arm)).toBeLessThanOrEqual(62);
      for (const v of Object.values(layers)) expect(v).toBeGreaterThanOrEqual(0);
      for (const v of Object.values(layers)) expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('shows an hour as 60:00', () => {
    expect([windowClock(3600), windowClock(61), windowClock(0), windowClock(-4)]).toEqual(['60:00', '01:01', '00:00', '00:00']);
  });
});

describe('the desks', () => {
  it('has a different place for each of up to eight students, you in the front row', () => {
    for (let n = 1; n <= 8; n += 1) {
      for (let you = 0; you < n; you += 1) {
        const { spots, free } = deskSpots(Array.from({ length: n }, (_, i) => ({ you: i === you })));
        expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(n);
        expect(spots[you].y).toBe(Math.max(...spots.map((s) => s.y)));
        expect(Boolean(free)).toBe(n < 4);
        if (free) expect(spots).not.toContainEqual(free);
      }
    }
  });

  it('keeps everyone in place, lets a student who left go, and brings a new one in', () => {
    const [ada, ben, cho] = [member('Ada', { you: true, seat: 'a' }), member('Ben', { seat: 'b' }), member('Cho', { seat: 'c' })];
    const one = nextDesks([], [ada, ben]);
    const two = nextDesks(one, [ada, cho]);
    expect(two.map((d) => [d.key, d.leaving])).toEqual([['a', false], ['b', true], ['c', false]]);
    expect(comingOf(one, [...two].filter((d) => d.key !== 'c'))).toEqual({ kind: 'left', name: 'Ben' });
    expect(comingOf(one, two)).toEqual({ kind: 'joined', name: 'Cho' });
    // Nothing more to say about a desk that is already on its way out.
    expect(comingOf(two, nextDesks(two, [ada, cho]))).toBeNull();
    const away = nextDesks(one, [ada, { ...ben, here: false }]);
    expect(comingOf(one, away)).toEqual({ kind: 'away', name: 'Ben' });
    expect(comingOf(away, one)).toEqual({ kind: 'back', name: 'Ben' });
    // The student is never told about themselves.
    expect(comingOf(one, nextDesks(one, [{ ...ada, here: false }, ben]))).toBeNull();
  });

  it('never has more desks than places', () => {
    const full = Array.from({ length: 8 }, (_, i) => member(`S${i}`, { seat: `s${i}`, you: i === 0 }));
    const next = nextDesks(nextDesks([], full), [...full.slice(0, 7), member('New', { seat: 'n' })]);
    expect(next).toHaveLength(8);
    expect(next.every((d) => !d.leaving)).toBe(true);
  });

  it('tells two students of the same name apart, with or without seats from the server', () => {
    expect(deskKeys([member('Ada'), member('Ada'), member('Ada', { seat: 'x' })])).toEqual(['Ada#1', 'Ada#2', 'x']);
  });

  it('has a picture behind the desk for every avatar, and Ollie for one it does not know', () => {
    const pictures = AVATARS.map((a) => studentPicture(a.id));
    expect(pictures.every(Boolean)).toBe(true);
    expect(studentPicture('from-the-future')).toBe(studentPicture('ollie'));
    expect(studentPicture(null)).toBe(studentPicture('ollie'));
  });
});

describe('how long a cheer stays', () => {
  const S = { focusSec: 1500, breakSec: 300, rounds: 2 };
  const START = 1_000_000;
  it('is until the stretch it came in is over', () => {
    const at = (sec: number) => stretchStartMs(S, START, timerAt(S, START, START + sec * 1000));
    expect(at(10)).toBe(START);
    expect(at(1600)).toBe(START + 1500_000);
    expect(at(1900)).toBe(START + 1800_000);
    expect(at(9999)).toBe(START + 3300_000);
    expect(stretchStartMs(S, null, timerAt(S, null, START))).toBe(0);
  });

  it('measures progress within the stretch', () => {
    expect(progressOf(timerAt(S, START, START + 750_000))).toBe(0.5);
    expect(progressOf(timerAt(S, START, START + 9_999_000))).toBe(1);
    expect(progressOf(timerAt(S, null, START))).toBe(0);
  });
});
