/** @jest-environment node */
import { describe, expect, it, jest } from '@jest/globals';

import { CommunityError } from '@/community/api';
import { createLeagueApi, type LeagueBoard } from '@/league/api';
import { nudgeFor, timeLeft, xpText } from '@/league/format';

describe('timeLeft', () => {
  const now = Date.parse('2026-10-09T12:00:00Z');
  const in_ = (ms: number) => new Date(now + ms).toISOString();
  it('says how long until the league resets, in the two biggest units', () => {
    expect(timeLeft(in_(2 * 86400_000 + 5 * 3600_000 + 59 * 60_000), now)).toBe('2d 5h left');
    expect(timeLeft(in_(5 * 3600_000 + 12 * 60_000), now)).toBe('5h 12m left');
    expect(timeLeft(in_(34 * 60_000), now)).toBe('34m left');
  });
  it('does not go negative or show nonsense', () => {
    expect(timeLeft(in_(20_000), now)).toBe('Ending now');
    expect(timeLeft(in_(-60_000), now)).toBe('Ending now');
    expect(timeLeft('soon', now)).toBe('');
  });
});

describe('nudgeFor', () => {
  const you = (over: Partial<NonNullable<LeagueBoard['you']>>): NonNullable<LeagueBoard['you']> => ({ name: 'Ada', level: 3, xp: 100, rank: 3, above: null, ...over });
  it('names the student just ahead and how much it takes to pass them', () => {
    expect(nudgeFor(you({ xp: 150, above: { rank: 2, name: 'Ben', xp: 200 } }))).toBe('Only 51 XP to pass Ben (#2)!');
  });
  it('needs one more XP than a tie to pass', () => {
    expect(nudgeFor(you({ xp: 200, above: { rank: 2, name: 'Ben', xp: 201 } }))).toBe('Only 2 XP to pass Ben (#2)!');
  });
  it('celebrates first place, and never invents a rival', () => {
    expect(nudgeFor(you({ rank: 1, xp: 500 }))).toMatch(/first place/);
    expect(nudgeFor(you({ rank: 2, xp: 50, above: null }))).toBe('Keep earning XP to climb the board.');
  });
  it('asks a student with no XP yet to earn some', () => {
    expect(nudgeFor(you({ rank: null, xp: 0, above: { rank: 1, name: 'Ben', xp: 90 } }))).toBe('Only 91 XP to pass Ben (#1)!');
    expect(nudgeFor(you({ rank: null, xp: 0, above: null }))).toBe('Earn XP this week to join the ranking.');
  });
  it('formats XP with thousands separators', () => {
    expect(xpText(1980)).toBe('1,980 XP');
    expect(xpText(0)).toBe('0 XP');
  });
});

describe('the league API client', () => {
  const week = { number: 41, from: '2026-10-05', to: '2026-10-11', endsAt: '2026-10-11T23:00:00.000Z' };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const make = (f: jest.Mock<typeof fetch>, token: string | null = 'tok') => createLeagueApi(async () => token, f as unknown as typeof fetch);

  it('sends the token and the course, and returns the board', async () => {
    const board = { week, total: 0, rows: [], you: null };
    const f = jest.fn<typeof fetch>().mockResolvedValue(reply(200, board));
    expect(await make(f).board('GCE_AL')).toEqual(board);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe('/api/league?path=GCE_AL');
    expect(((init as RequestInit).headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('fails without calling the server when nobody is signed in', async () => {
    const f = jest.fn<typeof fetch>();
    await expect(make(f, null).board('GCE_AL')).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(f).not.toHaveBeenCalled();
  });

  it('turns refusals, odd answers and a dead connection into errors the screen can read', async () => {
    const f = jest.fn<typeof fetch>();
    f.mockResolvedValueOnce(reply(503, { error: 'not_configured', message: 'The league is not set up on the server yet.' }));
    const a = await make(f).board('GCE_AL').catch((e) => e);
    expect(a).toBeInstanceOf(CommunityError);
    expect(a).toMatchObject({ status: 503, code: 'not_configured', message: 'The league is not set up on the server yet.' });
    expect(a.retryable).toBe(true);

    f.mockResolvedValueOnce(reply(200, { nonsense: true }));
    expect(await make(f).board('GCE_AL').catch((e) => e)).toBeInstanceOf(CommunityError);

    f.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }));
    expect(await make(f).board('GCE_AL').catch((e) => e)).toMatchObject({ status: 502, code: 'server' });

    f.mockRejectedValueOnce(new TypeError('Network request failed'));
    expect(await make(f).board('GCE_AL').catch((e) => e)).toMatchObject({ status: 0, code: 'offline' });
  });
});
