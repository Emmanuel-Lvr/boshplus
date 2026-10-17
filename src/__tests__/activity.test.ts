/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { IDLE_MS, isRecentlyActive, lastTouchAt, markTouch } from '@/lib/activity';

describe('activity', () => {
  it('remembers the last touch', () => {
    markTouch(1234);
    expect(lastTouchAt()).toBe(1234);
  });
  it('counts a student as here for a few minutes after a touch, and away after that', () => {
    expect(isRecentlyActive(1_000, 1_000)).toBe(true);
    expect(isRecentlyActive(1_000 + IDLE_MS, 1_000)).toBe(true);
    expect(isRecentlyActive(1_000 + IDLE_MS + 1, 1_000)).toBe(false);
  });
  it('allows a few minutes (reading a long answer is studying)', () => {
    expect(IDLE_MS).toBeGreaterThanOrEqual(2 * 60_000);
  });
});
