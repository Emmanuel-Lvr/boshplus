import { describe, expect, it } from '@jest/globals';

import { FREE_LIMITS_ENABLED, practiceLeft, questionsLeft } from '@/store/tutor';

describe('free daily limits', () => {
  it('are off for now, so students are never stopped', () => {
    expect(FREE_LIMITS_ENABLED).toBe(false);
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(questionsLeft({ day, count: 999 }, false)).toBe(Infinity);
    expect(practiceLeft({ day, count: 999 }, false)).toBe(Infinity);
  });
});
