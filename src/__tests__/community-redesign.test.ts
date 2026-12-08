import { describe, expect, it } from '@jest/globals';

import { contactExcerpt, findContact, maskContact } from '@/community/contact';
import { localCheck } from '@/server/community-safety';
import { weekDates } from '@/components/community/LeagueView';

describe('what Ollie kept private (board 4)', () => {
  it('finds the same contact details the server blocks, and says which kind', () => {
    expect(findContact('if anyone understands this please call me on 677 123 456')?.kind).toBe('phone');
    expect(findContact('write to ada@mail.com')?.kind).toBe('email');
    expect(findContact('see www.answers.com for it')?.kind).toBe('link');
    expect(findContact('add me on whatsapp')?.kind).toBe('handle');
    expect(findContact('papers 2019 2020 2021 2022 please')).toBeNull();
    expect(findContact('what is 3.14159265 to 3 places?')).toBeNull();
    // The server and the sheet agree.
    for (const text of ['call me on 677 123 456', 'papers 2019 2020 2021', 'ada@mail.com', 'just maths']) {
      expect(localCheck(text) !== null).toBe(findContact(text) !== null);
    }
  });

  it('hides most of the detail so the sheet never repeats it', () => {
    expect(maskContact('677 123 456', 'phone')).toBe('6•• ••• •••');
    expect(maskContact('ada@mail.com', 'email')).toBe('ad•@••••.•••');
    const f = findContact('if anyone understands this please call me on 677 123 456')!;
    const piece = contactExcerpt(f);
    expect(piece.masked).toBe('6•• ••• •••');
    expect(`${piece.before}${piece.masked}`).toContain('call me on');
    expect(JSON.stringify(piece)).not.toContain('123');
  });
});

describe('the League week', () => {
  it('shows the week as a short date range', () => {
    expect(weekDates('2026-12-01', '2026-12-07', 'en')).toBe('1–7 Dec');
    expect(weekDates('2026-11-30', '2026-12-06', 'en')).toBe('30 Nov–6 Dec');
    expect(weekDates('bad', '2026-12-06', 'en')).toBe('');
  });
});
