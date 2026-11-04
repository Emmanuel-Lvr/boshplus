/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/exams+api';
import { parseAnswers, parsePaper, parseQuestions } from '@/server/exams';

// SYNTHETIC papers only.
const ATTEMPT = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const paper = (over: Record<string, unknown> = {}) => ({ ref: 'ai-HND-math-abc', source: 'ai', path: 'HND', subjectId: 'hnd-math', subject: 'Mathematics', label: 'Practice Paper 1', durationMin: 20, ...over });
const questions = (n = 3) => Array.from({ length: n }, (_, i) => ({ ref: `q${i}`, prompt: `SYNTHETIC ${i}?`, options: ['A', 'B', 'C'], correct: i % 3, explanation: 'Because.' }));
const snapshot = (over: Record<string, unknown> = {}) => ({
  id: ATTEMPT, clientId: 'ex_client_01', paperRef: 'ai-HND-math-abc', mode: 'exam', status: 'in_progress', startedAt: '2026-11-04T09:00:00Z', deadlineAt: '2026-11-04T09:20:00Z',
  submittedAt: null, submittedBy: null, serverNow: '2026-11-04T09:00:01Z', count: 3, answers: [], result: null, ...over,
});

describe('what the app may send', () => {
  it('takes an AI paper and its questions, and refuses anything broken', () => {
    expect(parsePaper(paper())).toEqual(paper());
    expect(parsePaper(paper({ source: 'official' }))).toBeNull();
    expect(parsePaper(paper({ path: 'MBA' }))).toBeNull();
    expect(parsePaper(paper({ ref: 'has spaces' }))).toBeNull();
    expect(parsePaper(paper({ durationMin: 0 }))).toBeNull();
    expect(parseQuestions(questions())).toHaveLength(3);
    expect(parseQuestions([])).toBeNull();
    expect(parseQuestions([{ ...questions(1)[0], correct: 3 }])).toBeNull();
    expect(parseQuestions([{ ...questions(1)[0], options: ['only one'] }])).toBeNull();
  });

  it('takes answers as index, choice or blank, flag and change number', () => {
    expect(parseAnswers(undefined)).toEqual([]);
    expect(parseAnswers([{ idx: 0, choice: 2, flagged: true, seq: 4 }, { idx: 1, choice: null, seq: 5 }])).toEqual([
      { idx: 0, choice: 2, flagged: true, seq: 4 },
      { idx: 1, choice: null, flagged: false, seq: 5 },
    ]);
    expect(parseAnswers([{ idx: 0, choice: 9, seq: 1 }])).toBeNull();
    expect(parseAnswers([{ idx: -1, choice: 0, seq: 1 }])).toBeNull();
    expect(parseAnswers('nope')).toBeNull();
  });
});

/* ------------------------------------------------------------------ the route, with a fake login and a fake database */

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

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const saved: Record<string, string | undefined> = {};
let dbCalls: { fn: string; args: Record<string, any> }[];
let dbAnswer: (fn: string, args: Record<string, any>) => unknown;

beforeEach(() => {
  dbCalls = [];
  dbAnswer = () => snapshot();
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn, args });
    return Response.json(dbAnswer(fn, args) as never);
  });
  global.fetch = mockFetch as never;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

let n = 0;
const newUser = () => `user_exam${String(++n).padStart(4, '0')}`;
async function get(who: string | null, query: string) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.5.5.5' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request(`http://localhost/api/exams?${query}`, { headers }));
  return { status: r.status, body: (await r.json()) as any };
}
async function post(who: string | null, body: unknown) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.5.5.5', 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await POST(new Request('http://localhost/api/exams', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}

describe('/api/exams', () => {
  it('needs a login, and says so when the server is not set up', async () => {
    expect((await get(null, `view=attempt&id=${ATTEMPT}`)).status).toBe(401);
    delete process.env.SUPABASE_URL;
    expect((await get(newUser(), `view=attempt&id=${ATTEMPT}`)).status).toBe(503);
  });

  it('starts an attempt as the token\'s student, with the time only for Exam mode', async () => {
    const who = newUser();
    const r = await post(who, { action: 'start', paper: paper(), questions: questions(), mode: 'exam', clientId: 'ex_client_01', minutes: 20, p_user: 'user_other' });
    expect(r.status).toBe(200);
    expect(dbCalls[0].fn).toBe('ex_start');
    expect(dbCalls[0].args).toMatchObject({ p_user: who, p_mode: 'exam', p_client: 'ex_client_01', p_minutes: 20 });
    await post(who, { action: 'start', paper: paper(), questions: questions(), mode: 'learning', clientId: 'ex_client_02', minutes: 20 });
    expect(dbCalls[1].args.p_minutes).toBeNull();
    expect((await post(who, { action: 'start', paper: paper(), questions: questions(), mode: 'exam', clientId: 'ex_client_03' })).status).toBe(400);
    expect((await post(who, { action: 'start', paper: paper({ source: 'official' }), questions: questions(), mode: 'exam', clientId: 'ex_client_04', minutes: 20 })).status).toBe(400);
  });

  it('saves and hands in answers through the database, which marks them', async () => {
    const who = newUser();
    await post(who, { action: 'save', attempt: ATTEMPT, answers: [{ idx: 0, choice: 1, seq: 1 }] });
    dbAnswer = () => snapshot({ status: 'submitted', result: { score: 1, max: 3, right: 1, wrong: 0, blank: 2, answers: [], topics: [] } });
    const r = await post(who, { action: 'submit', attempt: ATTEMPT, answers: [] });
    expect(dbCalls.map((c) => c.fn)).toEqual(['ex_save', 'ex_submit']);
    expect(dbCalls[0].args).toEqual({ p_user: who, p_attempt: ATTEMPT, p_answers: [{ idx: 0, choice: 1, flagged: false, seq: 1 }] });
    expect(r.body.result.score).toBe(1);
  });

  it('passes on the database\'s refusals with their own status', async () => {
    const who = newUser();
    dbAnswer = () => ({ error: 'paper_changed' });
    expect((await post(who, { action: 'start', paper: paper(), questions: questions(), mode: 'learning', clientId: 'ex_client_05' })).status).toBe(409);
    dbAnswer = () => ({ error: 'not_found' });
    expect((await get(who, `view=attempt&id=${ATTEMPT}`)).status).toBe(404);
    expect((await get(who, 'view=attempt&id=not-a-uuid')).status).toBe(404);
    expect((await post(who, { action: 'save', attempt: ATTEMPT, answers: 'x' })).status).toBe(400);
  });

  it('lists handed-in attempts', async () => {
    dbAnswer = () => [{ id: ATTEMPT, subject: 'Mathematics', score: 2, maxScore: 3 }];
    const r = await get(newUser(), 'view=history');
    expect(r.body.items[0].subject).toBe('Mathematics');
  });

  it('takes a report from any student, and shows and resolves reports for the owner only', async () => {
    const who = newUser();
    dbAnswer = () => ({ ok: true, already: false });
    const sent = await post(who, { action: 'report', source: 'official', ref: 'pp_1', reason: 'missing_pages', note: 'Page 4', title: 'SYNTHETIC' });
    expect(sent.body).toEqual({ ok: true, already: false });
    expect(dbCalls.at(-1)).toEqual({ fn: 'pr_report', args: { p_user: who, p_source: 'official', p_ref: 'pp_1', p_reason: 'missing_pages', p_note: 'Page 4', p_title: 'SYNTHETIC' } });
    expect((await post(who, { action: 'report', source: 'official', ref: 'pp_1', reason: 'boring' })).status).toBe(400);
    dbAnswer = () => ({ error: 'slow_down' });
    expect((await post(who, { action: 'report', source: 'official', ref: 'pp_2', reason: 'other' })).status).toBe(429);

    expect((await get(who, 'view=reports')).status).toBe(403);
    expect((await post(who, { action: 'resolve', source: 'official', ref: 'pp_1', reason: 'missing_pages' })).status).toBe(403);
    const before = process.env.ADMIN_USER_IDS;
    process.env.ADMIN_USER_IDS = who;
    try {
      dbAnswer = () => [{ id: 'r1', source: 'official', ref: 'pp_1', title: 'SYNTHETIC', reason: 'missing_pages', students: 2, lastAt: '2026-11-04T09:00:00Z', notes: ['Page 4'] }];
      expect((await get(who, 'view=reports')).body.items[0].students).toBe(2);
      dbAnswer = () => 2;
      expect((await post(who, { action: 'resolve', source: 'official', ref: 'pp_1', reason: 'missing_pages' })).body).toEqual({ resolved: 2 });
    } finally {
      if (before === undefined) delete process.env.ADMIN_USER_IDS;
      else process.env.ADMIN_USER_IDS = before;
    }
  });
});
