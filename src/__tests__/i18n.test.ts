import { describe, expect, it } from '@jest/globals';

import { STRINGS } from '@/i18n/strings';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  const keys = Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[];

  it('has every English string in French', () => {
    for (const key of keys) expect(STRINGS.fr[key]).toBeTruthy();
    expect(Object.keys(STRINGS.fr).sort()).toEqual([...keys].sort());
  });

  it('uses the same placeholders in both languages', () => {
    for (const key of keys) expect(placeholders(STRINGS.fr[key])).toEqual(placeholders(STRINGS.en[key]));
  });
});
