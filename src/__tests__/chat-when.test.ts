import { describe, expect, it } from '@jest/globals';

import { whenLabel } from '@/components/tutor/ChatHistorySheet';

describe('whenLabel', () => {
  const now = new Date(2026, 9, 7, 16, 30).getTime();
  const labels = { yesterday: 'Yesterday' };

  it('shows the time for today, "Yesterday", then the date', () => {
    expect(whenLabel(new Date(2026, 9, 7, 9, 5).getTime(), now, labels)).toMatch(/9:05|09:05/);
    expect(whenLabel(new Date(2026, 9, 6, 23, 59).getTime(), now, labels)).toBe('Yesterday');
    expect(whenLabel(new Date(2026, 9, 1, 12, 0).getTime(), now, labels)).toMatch(/1/);
    expect(whenLabel(new Date(2026, 9, 1, 12, 0).getTime(), now, labels)).not.toBe('Yesterday');
  });

  it('counts calendar days, not 24-hour spans', () => {
    // 00:10 today vs 23:50 yesterday is yesterday, even though only 20 minutes apart.
    const justAfterMidnight = new Date(2026, 9, 7, 0, 10).getTime();
    expect(whenLabel(new Date(2026, 9, 6, 23, 50).getTime(), justAfterMidnight, labels)).toBe('Yesterday');
  });
});
