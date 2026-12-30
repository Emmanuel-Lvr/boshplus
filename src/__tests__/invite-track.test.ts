import { describe, expect, test } from '@jest/globals';

import { STRINGS } from '@/i18n/strings';
import { cleanCode, isCode, withDash } from '@/invite/code';
import { inviteWords, whatsAppUrl, withLink } from '@/invite/message';
import { firstPlace, placesOf } from '@/invite/track';
import type { InviteFriend, InviteState } from '@/invite/types';
import { fullDate, longDate, shortDay } from '@/lib/plain-date';

const friend = (id: string, over: Partial<InviteFriend> = {}): InviteFriend => ({ id, name: id, avatar: null, status: 'done', paid: true, cheered: false, joinedAt: '2027-03-02T10:00:00Z', doneAt: '2027-03-03T10:00:00Z', ...over });
const state = (over: Partial<InviteState>): InviteState => ({ code: 'ADA-7K2M', month: 0, limit: 5, resets: '2027-04-01', gold: false, friends: [], gift: null, canEnter: false, weeks: [], ...over });

describe('this month’s five places', () => {
  test('nobody yet: the first place is free and the rest come later', () => {
    const places = placesOf(state({}));
    expect(places.map((p) => p.kind)).toEqual(['free', 'later', 'later', 'later', 'later']);
    expect(firstPlace(places)).toBe(0);
  });

  test('friends who finished come first, then those still to finish, and last month’s are left out', () => {
    const places = placesOf(state({ month: 2, friends: [friend('old', { doneAt: '2027-02-20T10:00:00Z' }), friend('bih'), friend('eko', { status: 'waiting', paid: false, doneAt: null }), friend('nga')] }));
    expect(places.map((p) => ('friend' in p ? p.friend.name : p.kind))).toEqual(['bih', 'nga', 'eko', 'free', 'later']);
    expect(firstPlace(places)).toBe(2);
  });

  test('a friend who finished after five were paid does not take a place', () => {
    const places = placesOf(state({ month: 5, friends: [...'abcde'].map((n) => friend(n)).concat(friend('f', { paid: false })) }));
    expect(places.map((p) => ('friend' in p ? p.friend.name : p.kind))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  test('January starts in January', () => {
    expect(placesOf(state({ resets: '2028-01-01', month: 1, friends: [friend('x', { doneAt: '2027-12-31T22:00:00Z' })] }))[0].kind).toBe('done');
    // 23:30 on 31 December in London time is already January in Cameroon.
    expect(placesOf(state({ resets: '2028-02-01', month: 1, friends: [friend('x', { doneAt: '2027-12-31T23:30:00Z' })] }))[0].kind).toBe('done');
  });
});

test('a code can be typed, pasted with its dash, or pasted as a link', () => {
  for (const raw of ['ada7k2m', 'ADA-7K2M', ' ada 7k2m ', 'https://boshplus.vercel.app/i/ADA-7K2M']) expect(cleanCode(raw)).toBe('ADA7K2M');
  expect(isCode('ADA7K2M')).toBe(true);
  expect(isCode('ADA7K2')).toBe(false);
  expect(withDash('AD')).toBe('AD');
});

test('the message names the student’s own exam, and always carries the link', () => {
  expect(inviteWords('en', 'HND', 'ADA-7K2M')).toContain('for HND with BoshPlus');
  expect(inviteWords('fr', 'BTS', 'ADA7K2M')).toContain('l’examen BTS');
  const sent = withLink('Come and revise ', 'ADA-7K2M');
  expect(sent).toBe('Come and revise\n\nhttps://boshplus.vercel.app/i/ADA-7K2M');
  expect(decodeURIComponent(whatsAppUrl(sent).split('text=')[1])).toBe(sent);
});

test('dates in words', () => {
  expect(longDate('2027-01-01', 'en')).toBe('1 January');
  expect(longDate('2027-01-01', 'fr')).toBe('1er janvier');
  expect(fullDate('2027-04-11', 'en')).toBe('Sunday 11 April');
  expect(fullDate('2027-04-11', 'fr')).toBe('dimanche 11 avril');
  expect(shortDay('2027-04-11', 'fr')).toBe('dim');
});

test('both languages have the invite words with the same blanks', () => {
  const blanks = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
  for (const key of Object.keys(STRINGS.en).filter((k) => k.startsWith('invite.')) as (keyof typeof STRINGS.en)[]) expect(blanks(STRINGS.fr[key])).toEqual(blanks(STRINGS.en[key]));
});
