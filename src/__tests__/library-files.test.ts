import { describe, expect, it, jest } from '@jest/globals';

import { toCount } from '@/library/files';

jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));

describe('byte counts from the file system', () => {
  it('turns BigInt, number and numeric text into ordinary numbers', () => {
    expect(toCount(BigInt(1200))).toBe(1200);
    expect(toCount(1200)).toBe(1200);
    expect(toCount('1200')).toBe(1200);
    expect(toCount(BigInt(1200)) === 1200).toBe(true);
  });

  it('gives null for anything that is not a count', () => {
    expect(toCount(undefined)).toBeNull();
    expect(toCount('')).toBeNull();
    expect(toCount(NaN)).toBeNull();
    expect(toCount({})).toBeNull();
  });
});
