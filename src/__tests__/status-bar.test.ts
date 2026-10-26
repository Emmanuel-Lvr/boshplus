import { describe, expect, it } from '@jest/globals';

import { statusBarStyleFor } from '@/components/layout/SystemStatusBar';

describe('status bar icon colour', () => {
  it('follows the theme when the app draws under the status bar', () => {
    expect(statusBarStyleFor('android', 32, 32)).toBe('auto');
    expect(statusBarStyleFor('ios', 59, undefined)).toBe('auto');
  });

  it('uses light icons when an Android phone starts the app below a black notch strip', () => {
    // itel / Tecno / Infinix with the notch hidden: the app gets no top inset, the status bar is still 32 tall.
    expect(statusBarStyleFor('android', 0, 32)).toBe('light');
  });

  it('never guesses on iOS or when Android reports no status bar', () => {
    expect(statusBarStyleFor('ios', 0, undefined)).toBe('auto');
    expect(statusBarStyleFor('android', 0, 0)).toBe('auto');
    expect(statusBarStyleFor('android', 0, undefined)).toBe('auto');
  });
});
