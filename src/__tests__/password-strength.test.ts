import { describe, expect, it } from '@jest/globals';

import { passwordScore } from '@/components/auth/PasswordStrength';

describe('password strength bar', () => {
  it('stays at one bar under the 8-character rule, however mixed', () => {
    expect(passwordScore('')).toBe(0);
    expect(passwordScore('Ab1!')).toBe(1);
  });

  it('adds a bar for length 12+, a digit or symbol, and mixed case', () => {
    expect(passwordScore('revision')).toBe(1);
    expect(passwordScore('revision9')).toBe(2);
    expect(passwordScore('Revision9')).toBe(3);
    expect(passwordScore('RevisionTime2026')).toBe(4);
  });
});
