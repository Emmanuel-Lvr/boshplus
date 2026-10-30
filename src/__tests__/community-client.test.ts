/** @jest-environment node */
import { describe, expect, it, jest } from '@jest/globals';

import { CommunityError, createCommunityApi } from '@/community/api';
import { avatarFor, initialsOf, timeAgo } from '@/community/format';
import { feedFilters, topicChoices, topicLook } from '@/community/topics';

describe('timeAgo', () => {
  const now = Date.parse('2026-10-09T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();
  it('says how long ago in the biggest sensible unit', () => {
    expect(timeAgo(ago(5_000), now)).toBe('just now');
    expect(timeAgo(ago(3 * 60_000), now)).toBe('3m ago');
    expect(timeAgo(ago(59 * 60_000), now)).toBe('59m ago');
    expect(timeAgo(ago(5 * 3600_000), now)).toBe('5h ago');
    expect(timeAgo(ago(2 * 86400_000), now)).toBe('2d ago');
  });
  it('shows a date after a week, and never goes negative when the phone clock is behind', () => {
    expect(timeAgo(ago(10 * 86400_000), now)).toMatch(/^29 Sep/);
    expect(timeAgo(new Date(now + 60_000).toISOString(), now)).toBe('just now');
    expect(timeAgo('not a date', now)).toBe('');
  });
});

describe('avatars', () => {
  it('uses one or two initials', () => {
    expect(initialsOf('Ada')).toBe('A');
    expect(initialsOf('Jean-Paul')).toBe('JP');
    expect(initialsOf('')).toBe('?');
  });
  it('always gives the same colours to the same name', () => {
    expect(avatarFor('Ada')).toEqual(avatarFor('Ada'));
    expect(avatarFor('Ada')).toHaveProperty('bg');
  });
});

describe('topics', () => {
  it('offers General and Past Papers first, then the student\'s own subjects, then the rest of the course', () => {
    const mine = ['al-physics'];
    const ids = topicChoices('GCE_AL', mine).map((t) => t.id);
    expect(ids.slice(0, 3)).toEqual(['general', 'papers', 'al-physics']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(5);
  });
  it('only offers subjects of the course itself', () => {
    expect(topicChoices('GCE_OL').every((t) => t.id === 'general' || t.id === 'papers' || !t.id.startsWith('al-'))).toBe(true);
  });
  it('puts "All Topics" in front for the feed', () => {
    expect(feedFilters('GCE_AL')[0]).toEqual({ id: 'all', label: 'All Topics' });
  });
  it('gives every topic a tag, including one the app no longer knows', () => {
    expect(topicLook('general').label).toBe('General');
    expect(topicLook('papers').label).toBe('Past Papers');
    expect(topicLook('al-physics').label).toMatch(/physics/i);
    expect(topicLook('retired-subject').label).toBe('Other');
  });
});

describe('the API client', () => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const make = (fetchImpl: jest.Mock<typeof fetch>, token: string | null = 'tok') => createCommunityApi(async () => token, fetchImpl as unknown as typeof fetch);

  it('sends the session token and builds the feed query', async () => {
    const f = jest.fn<typeof fetch>().mockResolvedValue(reply(200, { posts: [{ id: 'a' }], next: '2026-10-09T10:00:00.000Z' }));
    const page = await make(f).feed({ path: 'GCE_AL', topic: 'papers', q: '  gravity ', before: '2026-10-09T11:00:00.000Z' });
    expect(page).toEqual({ posts: [{ id: 'a' }], next: '2026-10-09T10:00:00.000Z' });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe('/api/community?path=GCE_AL&topic=papers&q=gravity&before=2026-10-09T11%3A00%3A00.000Z');
    expect((init as RequestInit).method).toBe('GET');
    expect(((init as RequestInit).headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('leaves out an empty search', async () => {
    const f = jest.fn<typeof fetch>().mockResolvedValue(reply(200, { posts: [], next: null }));
    await make(f).feed({ path: 'HND', topic: 'all', q: '   ' });
    expect(String(f.mock.calls[0][0])).toBe('/api/community?path=HND&topic=all');
  });

  it('posts the actions the server expects', async () => {
    const f = jest.fn<typeof fetch>().mockImplementation(async () => reply(200, { post: { id: 'p' }, reply: { id: 'r' }, liked: true, likes: 3, hidden: true }));
    const api = make(f);
    expect((await api.ask({ path: 'GCE_AL', topic: 'general', title: 'A title', body: '', name: 'Ada' })).id).toBe('p');
    expect((await api.reply({ post: 'p', body: 'Hi', name: 'Ada' })).id).toBe('r');
    expect(await api.like('reply', 'r')).toEqual({ liked: true, likes: 3 });
    await api.solve('p', null);
    expect(await api.report('post', 'p', 'spam')).toEqual({ hidden: true });
    await api.remove('post', 'p');
    const bodies = f.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)));
    expect(bodies.map((b) => b.action)).toEqual(['post', 'reply', 'like', 'solve', 'report', 'delete']);
    expect(bodies[3]).toEqual({ action: 'solve', post: 'p', reply: null });
  });

  it('fails with a sign-in message, without calling the server, when there is no token', async () => {
    const f = jest.fn<typeof fetch>();
    await expect(make(f, null).feed({ path: 'GCE_AL', topic: 'all' })).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(f).not.toHaveBeenCalled();
  });

  it('turns the server\'s refusals into errors the screens can read', async () => {
    const f = jest.fn<typeof fetch>();
    f.mockResolvedValueOnce(reply(422, { error: 'blocked', reason: 'contact', message: 'Please keep phone numbers out.' }));
    const blocked = await make(f).ask({ path: 'GCE_AL', topic: 'general', title: 'Call 677', body: '', name: 'Ada' }).catch((e) => e);
    expect(blocked).toBeInstanceOf(CommunityError);
    expect(blocked).toMatchObject({ status: 422, code: 'blocked', reason: 'contact', message: 'Please keep phone numbers out.' });
    expect(blocked.blocked).toBe(true);
    expect(blocked.retryable).toBe(false);

    f.mockResolvedValueOnce(reply(503, { error: 'safety_unavailable', message: 'Try again in a moment.' }));
    const busy = await make(f).reply({ post: 'p', body: 'x', name: 'A' }).catch((e) => e);
    expect(busy.retryable).toBe(true);

    f.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }));
    const html = await make(f).discussion('p').catch((e) => e);
    expect(html).toMatchObject({ status: 502, code: 'server' });
    expect(html.message).toBe('Something went wrong. Please try again.');
  });

  it('reports a dead connection as offline', async () => {
    const f = jest.fn<typeof fetch>().mockRejectedValue(new TypeError('Network request failed'));
    const e = await make(f).feed({ path: 'GCE_AL', topic: 'all' }).catch((x) => x);
    expect(e).toMatchObject({ status: 0, code: 'offline' });
    expect(e.retryable).toBe(true);
  });
});
