/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/community+api';
import { cleanName, cleanText, parseListQuery, parseNewPost, parseNewReply, topicAllowed } from '@/server/community';

// The AI behind the safety check is faked: what matters here is what the route does with its answer.
const mockAsk = jest.fn<(provider: string, system: string, messages: { content: string }[]) => Promise<string>>();
jest.mock('@/server/tutor-providers', () => ({
  pickProvider: () => 'gemini',
  hasKey: () => true,
  generateReply: (provider: string, system: string, messages: { content: string }[]) => mockAsk(provider, system, messages),
}));

/* ------------------------------------------------------------------ signing tokens like Clerk does */

const ISSUER = 'https://clerk.example.com';
const enc = new TextEncoder();
const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

let privateKey: CryptoKey;
let pem: string;
beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  privateKey = pair.privateKey;
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  let bin = '';
  for (const b of spki) bin += String.fromCharCode(b);
  pem = `-----BEGIN PUBLIC KEY-----\n${btoa(bin)}\n-----END PUBLIC KEY-----`;
});

async function tokenFor(userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'k1' }));
  const body = b64url(JSON.stringify({ sub: userId, iss: ISSUER, exp: now + 60, nbf: now - 5 }));
  const sig = await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, privateKey, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

/* ------------------------------------------------------------------ a scripted database: the SQL itself is tested in supabase/tests */

const ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const ID2 = '4a3c9d2f-6e5b-4f70-8b8c-2d3e4f5a6b7c';
let dbCalls: { fn: string; args: Record<string, any> }[];
let dbAnswers: Record<string, (args: Record<string, any>) => unknown>;

const POST_JSON = { id: ID, authorName: 'Ada', authorLevel: 6, topic: 'al-physics', title: 'Why is it -g?', body: '', likes: 0, replies: 0, solved: false, solvedReplyId: null, createdAt: '2026-10-09T10:00:00Z', liked: false, mine: true };

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  dbCalls = [];
  dbAnswers = {
    forum_author_xp: () => 1250, // level 6 (level 6 starts at 1000 XP, level 7 at 1500)
    forum_list: () => ({ posts: [POST_JSON], next: null }),
    forum_get: () => ({ ok: true, post: POST_JSON, replies: [] }),
    forum_create_post: () => ({ ok: true, post: POST_JSON }),
    forum_create_reply: () => ({ ok: true, reply: { id: ID2, authorName: 'Ada', authorLevel: 6, body: 'x', likes: 0, createdAt: '', liked: false, mine: true, byAsker: false } }),
    forum_toggle_like: () => ({ ok: true, liked: true, likes: 1 }),
    forum_mark_solved: (a) => ({ ok: true, solvedReplyId: a.p_reply }),
    forum_report: () => ({ ok: true, hidden: false }),
    forum_delete: () => ({ ok: true }),
  };
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockAsk.mockReset();
  mockAsk.mockResolvedValue('{"verdict":"ok"}');
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn, args });
    const answer = dbAnswers[fn];
    return answer ? Response.json(answer(args) as never) : new Response('no such function', { status: 404 });
  });
  global.fetch = mockFetch as never;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

let nextUser = 0;
/** A student nobody has used yet, so the rate limits of other tests do not count against this one. */
const newUser = () => `user_forum${String(++nextUser).padStart(4, '0')}`;

async function get(who: string | null, query: string) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.1.1.1' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const response = await GET(new Request(`http://localhost/api/community?${query}`, { headers }));
  return { status: response.status, body: (await response.json()) as any };
}
async function post(who: string | null, body: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '10.1.1.1' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const response = await POST(new Request('http://localhost/api/community', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as any };
}
const calls = (fn: string) => dbCalls.filter((c) => c.fn === fn);

const NEW_POST = { action: 'post', path: 'GCE_AL', topic: 'al-physics', title: 'Why is vertical acceleration -g?', body: 'I do not see why.', name: 'Ada' };

/* ------------------------------------------------------------------ cleaning and parsing */

describe('cleaning what the app sends', () => {
  it('strips control and invisible characters and tidies spacing', () => {
    expect(cleanText('  Hello\u0000 wor\u200Bld \r\n\r\n\r\n\r\nBye  ', 100)).toBe('Hello world\n\nBye');
    expect(cleanText('x'.repeat(50), 10)).toBe('x'.repeat(10));
    expect(cleanText(42, 10)).toBe('');
  });
  it('shows one clean first name', () => {
    expect(cleanName('Ada Lovelace')).toBe('Ada');
    expect(cleanName("  Jean-Paul   ")).toBe('Jean-Paul');
    expect(cleanName('Zoë')).toBe('Zoë');
    expect(cleanName('<b>Ada</b>')).toBe('bAdab');
    expect(cleanName('')).toBe('Student');
    expect(cleanName(undefined)).toBe('Student');
    expect(cleanName('a'.repeat(80))).toHaveLength(24);
  });
  it('allows general and papers on every path, and a subject only on its own path', () => {
    expect(topicAllowed('GCE_AL', 'general')).toBe(true);
    expect(topicAllowed('HND', 'papers')).toBe(true);
    expect(topicAllowed('GCE_AL', 'al-physics')).toBe(true);
    expect(topicAllowed('GCE_OL', 'al-physics')).toBe(false);
    expect(topicAllowed('GCE_AL', 'nonsense')).toBe(false);
  });
  it('validates a new post', () => {
    expect(parseNewPost(NEW_POST)).toEqual({ path: 'GCE_AL', topic: 'al-physics', title: 'Why is vertical acceleration -g?', body: 'I do not see why.', name: 'Ada' });
    expect(parseNewPost({ ...NEW_POST, title: 'Hi' })).toHaveProperty('error');
    expect(parseNewPost({ ...NEW_POST, path: 'MBA' })).toHaveProperty('error');
    expect(parseNewPost({ ...NEW_POST, topic: 'al-chemistry-of-nothing' })).toHaveProperty('error');
    expect(parseNewPost(null)).toHaveProperty('error');
    // A title is one line, a body may be empty, and both are cut to size.
    const long = parseNewPost({ ...NEW_POST, title: `Line one\nline two ${'y'.repeat(300)}`, body: '' }) as any;
    expect(long.title).not.toContain('\n');
    expect(long.title.length).toBeLessThanOrEqual(140);
    expect(long.body).toBe('');
  });
  it('validates a reply and a feed query', () => {
    expect(parseNewReply({ post: ID, body: ' Because. ', name: 'Ben' })).toEqual({ post: ID, body: 'Because.', name: 'Ben' });
    expect(parseNewReply({ post: 'nope', body: 'x' })).toHaveProperty('error');
    expect(parseNewReply({ post: ID, body: '   ' })).toHaveProperty('error');
    expect(parseListQuery(new URLSearchParams('path=HND&topic=all&q=%20voltage%20'))).toEqual({ path: 'HND', topic: null, q: 'voltage', before: null });
    expect(parseListQuery(new URLSearchParams('path=HND&before=2026-10-09T10:00:00Z'))).toMatchObject({ before: '2026-10-09T10:00:00.000Z' });
    expect(parseListQuery(new URLSearchParams('path=XX'))).toHaveProperty('error');
    expect(parseListQuery(new URLSearchParams('path=HND&topic=a%20b'))).toHaveProperty('error');
    expect(parseListQuery(new URLSearchParams('path=HND&before=yesterday'))).toHaveProperty('error');
  });
});

/* ------------------------------------------------------------------ the route */

describe('who may use the forum', () => {
  it('says 503 when accounts or the database are not set up', async () => {
    delete process.env.SUPABASE_URL;
    expect((await get(newUser(), 'path=GCE_AL')).status).toBe(503);
  });
  it('turns away callers without a valid session token', async () => {
    expect((await get(null, 'path=GCE_AL')).status).toBe(401);
    expect((await post(null, NEW_POST)).status).toBe(401);
    expect(dbCalls).toHaveLength(0);
  });
});

describe('reading', () => {
  it('lists a course\'s feed for the student in the token', async () => {
    const who = newUser();
    const r = await get(who, 'path=GCE_AL&topic=al-physics&q=gravity&before=2026-10-09T10:00:00Z');
    expect(r.status).toBe(200);
    expect(r.body.posts).toHaveLength(1);
    expect(calls('forum_list')[0].args).toEqual({ p_user: who, p_path: 'GCE_AL', p_topic: 'al-physics', p_q: 'gravity', p_before: '2026-10-09T10:00:00.000Z', p_limit: 20 });
  });
  it('refuses a bad feed query before touching the database', async () => {
    expect((await get(newUser(), 'path=NOPE')).status).toBe(400);
    expect(dbCalls).toHaveLength(0);
  });
  it('opens one discussion, and 404s one that is gone or hidden', async () => {
    const who = newUser();
    expect((await get(who, `post=${ID}`)).body.post.id).toBe(ID);
    dbAnswers.forum_get = () => ({ ok: false, error: 'not_found' });
    const gone = await get(who, `post=${ID}`);
    expect(gone.status).toBe(404);
    expect(gone.body.error).toBe('not_found');
    expect((await get(who, 'post=not-an-id')).status).toBe(400);
  });
});

describe('asking a question', () => {
  it('saves it for the token\'s student, with the level worked out from their XP and a clean name', async () => {
    const who = newUser();
    const r = await post(who, { ...NEW_POST, name: 'Ada Lovelace', level: 999, userId: 'user_someone_else', p_user: 'user_x' });
    expect(r.status).toBe(201);
    expect(r.body.post.id).toBe(ID);
    const [create] = calls('forum_create_post');
    expect(create.args).toEqual({ p_user: who, p_name: 'Ada', p_level: 6, p_path: 'GCE_AL', p_topic: 'al-physics', p_title: NEW_POST.title, p_body: NEW_POST.body });
    expect(calls('forum_author_xp')[0].args).toEqual({ p_user: who });
  });

  it('shows Level 1 for a student with no synced progress yet', async () => {
    dbAnswers.forum_author_xp = () => 0;
    await post(newUser(), NEW_POST);
    expect(calls('forum_create_post')[0].args.p_level).toBe(1);
  });

  it('does not save a post with contact details, and does not even ask the AI', async () => {
    const r = await post(newUser(), { ...NEW_POST, body: 'Call me on 677 12 34 56' });
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: 'blocked', reason: 'contact' });
    expect(r.body.message).not.toContain('677');
    expect(mockAsk).not.toHaveBeenCalled();
    expect(calls('forum_create_post')).toHaveLength(0);
  });

  it('does not save a post the AI blocks', async () => {
    mockAsk.mockResolvedValue('{"verdict":"block","reason":"exam_leak"}');
    const r = await post(newUser(), NEW_POST);
    expect(r.status).toBe(422);
    expect(r.body.reason).toBe('exam_leak');
    expect(calls('forum_create_post')).toHaveLength(0);
  });

  it('does not save anything when the safety check cannot run', async () => {
    mockAsk.mockRejectedValue(new Error('Gemini is down'));
    const r = await post(newUser(), NEW_POST);
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('safety_unavailable');
    mockAsk.mockResolvedValue('what a lovely post');
    expect((await post(newUser(), NEW_POST)).status).toBe(503);
    expect(calls('forum_create_post')).toHaveLength(0);
  });

  it('asks the AI about the title, the body and the name together', async () => {
    await post(newUser(), NEW_POST);
    expect(mockAsk).toHaveBeenCalledTimes(1);
    const sent = mockAsk.mock.calls[0][2][0].content;
    expect(sent).toContain(NEW_POST.title);
    expect(sent).toContain(NEW_POST.body);
    expect(sent).toContain('Ada');
  });

  it('refuses bad input before checking or saving', async () => {
    for (const bad of [{ ...NEW_POST, title: 'Hi' }, { ...NEW_POST, topic: 'nonsense' }, { ...NEW_POST, path: undefined }]) {
      expect((await post(newUser(), bad)).status).toBe(400);
    }
    expect((await post(newUser(), 'not json')).status).toBe(400);
    expect((await post(newUser(), '[1,2]')).status).toBe(400);
    expect((await post(newUser(), { action: 'explode' })).status).toBe(400);
    expect(mockAsk).not.toHaveBeenCalled();
    expect(calls('forum_create_post')).toHaveLength(0);
  });

  it('limits how fast one student can post, but not the other students', async () => {
    const who = newUser();
    for (let i = 0; i < 4; i++) expect((await post(who, NEW_POST)).status).toBe(201);
    expect((await post(who, NEW_POST)).status).toBe(429);
    expect((await post(newUser(), NEW_POST)).status).toBe(201);
  });
});

describe('phone alerts after a reply or a chosen answer', () => {
  it('sends what the database queued once a reply is saved, and an answer chosen', async () => {
    dbAnswers.push_take = () => [];
    const who = newUser();
    await post(who, { action: 'reply', post: ID, body: 'Gravity never stops.', name: 'Ben' });
    expect(dbCalls.map((c) => c.fn)).toContain('push_take');
    dbCalls.length = 0;
    await post(who, { action: 'solve', post: ID, reply: ID2 });
    expect(dbCalls.map((c) => c.fn)).toContain('push_take');
  });
  it('does not send for a like, and a failed alert never fails the reply', async () => {
    const who = newUser();
    await post(who, { action: 'like', kind: 'post', id: ID });
    expect(dbCalls.map((c) => c.fn)).not.toContain('push_take');
    delete dbAnswers.push_take; // the database has no such function (migration 0011 not run): the reply still succeeds
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await post(who, { action: 'reply', post: ID, body: 'Gravity never stops.', name: 'Ben' });
    log.mockRestore();
    expect(r.status).toBe(201);
  });
});

describe('replying', () => {
  it('saves the reply for the token\'s student', async () => {
    const who = newUser();
    const r = await post(who, { action: 'reply', post: ID, body: 'Gravity never stops.', name: 'Ben' });
    expect(r.status).toBe(201);
    expect(calls('forum_create_reply')[0].args).toEqual({ p_user: who, p_name: 'Ben', p_level: 6, p_post: ID, p_body: 'Gravity never stops.' });
  });
  it('is checked like a post', async () => {
    mockAsk.mockResolvedValue('{"verdict":"block","reason":"abuse"}');
    const r = await post(newUser(), { action: 'reply', post: ID, body: 'You are so stupid', name: 'Ben' });
    expect(r.status).toBe(422);
    expect(calls('forum_create_reply')).toHaveLength(0);
  });
  it('404s when the discussion is gone', async () => {
    dbAnswers.forum_create_reply = () => ({ ok: false, error: 'not_found' });
    expect((await post(newUser(), { action: 'reply', post: ID, body: 'Hello there', name: 'Ben' })).status).toBe(404);
  });
});

describe('likes, answers, reports and deleting', () => {
  it('likes with the token\'s student, never one named in the request', async () => {
    const who = newUser();
    const r = await post(who, { action: 'like', kind: 'reply', id: ID, p_user: 'user_other' });
    expect(r.body).toEqual({ liked: true, likes: 1 });
    expect(calls('forum_toggle_like')[0].args).toEqual({ p_user: who, p_kind: 'reply', p_id: ID });
    expect((await post(who, { action: 'like', kind: 'comment', id: ID })).status).toBe(400);
    expect((await post(who, { action: 'like', kind: 'post', id: 'x' })).status).toBe(400);
  });

  it('lets the asker pick or clear the answer, and refuses anyone else with 403', async () => {
    const who = newUser();
    expect((await post(who, { action: 'solve', post: ID, reply: ID2 })).body).toEqual({ solvedReplyId: ID2 });
    expect((await post(who, { action: 'solve', post: ID, reply: null })).body).toEqual({ solvedReplyId: null });
    expect(calls('forum_mark_solved')[1].args).toEqual({ p_user: who, p_post: ID, p_reply: null });
    expect((await post(who, { action: 'solve', post: ID })).status).toBe(400);
    dbAnswers.forum_mark_solved = () => ({ ok: false, error: 'forbidden' });
    expect((await post(who, { action: 'solve', post: ID, reply: ID2 })).status).toBe(403);
  });

  it('reports with a known reason (anything else becomes "other"), and says when it was hidden', async () => {
    const who = newUser();
    await post(who, { action: 'report', kind: 'post', id: ID, reason: 'spam' });
    await post(who, { action: 'report', kind: 'post', id: ID, reason: '<script>' });
    expect(calls('forum_report').map((c) => c.args.p_reason)).toEqual(['spam', 'other']);
    dbAnswers.forum_report = () => ({ ok: true, hidden: true });
    expect((await post(who, { action: 'report', kind: 'post', id: ID })).body).toEqual({ hidden: true });
    dbAnswers.forum_report = () => ({ ok: false, error: 'own_content' });
    expect((await post(who, { action: 'report', kind: 'post', id: ID })).status).toBe(400);
  });

  it('deletes the student\'s own post, and 404s anyone else\'s', async () => {
    const who = newUser();
    expect((await post(who, { action: 'delete', kind: 'post', id: ID })).body).toEqual({ ok: true });
    expect(calls('forum_delete')[0].args).toEqual({ p_user: who, p_kind: 'post', p_id: ID });
    dbAnswers.forum_delete = () => ({ ok: false, error: 'not_found' });
    expect((await post(who, { action: 'delete', kind: 'post', id: ID })).status).toBe(404);
  });

  it('is not checked by the AI, since nothing new is written', async () => {
    await post(newUser(), { action: 'like', kind: 'post', id: ID });
    await post(newUser(), { action: 'report', kind: 'post', id: ID });
    expect(mockAsk).not.toHaveBeenCalled();
  });
});

describe('when the database misbehaves', () => {
  it('says 503 when it cannot be reached, without leaking details', async () => {
    mockFetch.mockImplementation(async () => {
      throw new Error('connect ECONNREFUSED 10.0.0.5:5432');
    });
    const r = await get(newUser(), 'path=GCE_AL');
    expect(r.status).toBe(503);
    expect(JSON.stringify(r.body)).not.toContain('10.0.0.5');
  });
});
