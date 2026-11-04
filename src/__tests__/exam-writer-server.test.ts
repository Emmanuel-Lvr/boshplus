/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/exams+api';
import { blueprintFor } from '@/server/exam-writer';
import type { PracticeQuestion } from '@/server/practice';

// The AI itself is not called here: writing a batch is replaced by a fake that returns SYNTHETIC questions.
const mockWrite = jest.fn<(...a: unknown[]) => Promise<{ questions: PracticeQuestion[]; dropped: number; replaced: number }>>();
jest.mock('@/server/exam-writer', () => {
  const actual = jest.requireActual<typeof import('@/server/exam-writer')>('@/server/exam-writer');
  return { ...actual, writeBatch: (...a: unknown[]) => mockWrite(...a) };
});

// The real one, not the fake the route uses.
const { writeBatch } = jest.requireActual<typeof import('@/server/exam-writer')>('@/server/exam-writer');

const q = (i: number): PracticeQuestion => ({ prompt: `SYNTHETIC ${i}?`, options: ['A', 'B', 'C', 'D'], correct: i % 4, explanation: 'Because.', hint: 'Think.', verified: true });
const topics = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, title: `Topic ${i}`, hint: `Covers ${i}` }));

describe('planning a paper', () => {
  it('splits a full mock into batches of five spread evenly over the syllabus', () => {
    const plan = blueprintFor(topics, 'Maths', 'mock', [], 40, () => 0);
    expect(plan).toHaveLength(8);
    expect(plan.every((b) => b.count === 5)).toBe(true);
    expect(new Set(plan.map((b) => b.topic)).size).toBe(8);
    expect(plan[0]).toEqual({ topic: 'Topic 0', hint: 'Covers 0', count: 5 });
  });

  it('turns round the chosen topics for a topic paper', () => {
    const plan = blueprintFor(topics, 'Maths', 'topics', ['t3', 't7'], 20);
    expect(plan.map((b) => b.topic)).toEqual(['Topic 3', 'Topic 7', 'Topic 3', 'Topic 7']);
  });

  it('writes a subject with no topic list as a whole', () => {
    expect(blueprintFor([], 'Maths', 'mock', [], 10)).toEqual([
      { topic: 'Maths', count: 5 },
      { topic: 'Maths', count: 5 },
    ]);
  });
});

describe('writing a batch', () => {
  const profile = { path: 'GCE_OL' as const, subjects: ['ol-math'] };
  const batch = { topic: 'Algebra', count: 5 };

  it('keeps what the checks keep, and writes the shortfall once more', async () => {
    const write = jest.fn<typeof import('@/server/practice').generatePractice>().mockResolvedValueOnce([q(1), q(2), q(3)]).mockResolvedValueOnce([q(3), q(4), q(5)]);
    const r = await writeBatch(profile, 'ol-math', batch, 'en', 'gemini', write);
    expect(r.questions.map((x) => x.prompt)).toEqual(['SYNTHETIC 1?', 'SYNTHETIC 2?', 'SYNTHETIC 3?', 'SYNTHETIC 4?', 'SYNTHETIC 5?']);
    expect(r).toMatchObject({ dropped: 2, replaced: 2 });
    expect(write.mock.calls[1][0]).toMatchObject({ count: 2, avoid: ['SYNTHETIC 1?', 'SYNTHETIC 2?', 'SYNTHETIC 3?'] });
  });

  it('does not write a second round when the first was slow', async () => {
    const write = jest.fn<typeof import('@/server/practice').generatePractice>().mockResolvedValueOnce([q(1), q(2)]);
    let t = 0;
    const r = await writeBatch(profile, 'ol-math', batch, 'en', 'gemini', write, () => (t += 50_000));
    expect(write).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ dropped: 3, replaced: 0 });
  });

  it('comes back empty rather than failing when the AI fails', async () => {
    const write = jest.fn<typeof import('@/server/practice').generatePractice>().mockRejectedValue(new Error('down'));
    const r = await writeBatch(profile, 'ol-math', batch, 'en', 'gemini', write);
    expect(r.questions).toEqual([]);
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

const JOB = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const job = (over: Record<string, unknown> = {}) => ({
  id: JOB, clientId: 'ex_job_00001', status: 'writing', subjectId: 'ol-math', subject: 'Mathematics', kind: 'mock', language: 'en', questionCount: 10, durationMin: 20, free: true,
  topics: ['Algebra', 'Geometry'], batches: 2, done: 0, written: 0, dropped: 0, replaced: 0, error: null, paperRef: null, ...over,
});
const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey', GEMINI_API_KEY: 'test-key' };
const saved: Record<string, string | undefined> = {};
let dbCalls: { fn: string; args: Record<string, any> }[];
let db: Record<string, (args: Record<string, any>) => unknown>;

beforeEach(() => {
  dbCalls = [];
  mockWrite.mockReset();
  mockWrite.mockResolvedValue({ questions: [q(0), q(1), q(2), q(3), q(4)], dropped: 0, replaced: 0 });
  db = {
    entitlement_get: () => ({ active: false }),
    ex_papers_for: () => 0,
    ex_job_create: () => job(),
    ex_job_claim: () => ({ ...job(), batch: 0, topic: 'Algebra', hint: null, count: 5 }),
    ex_job_put_batch: () => job({ done: 1, written: 5 }),
    ex_job_finish: () => job({ status: 'ready', done: 2, written: 10, paperRef: 'job-3f8c9b0e1b6a4c529d0e6a2f6f1c7a11' }),
    ex_paper: () => ({ ref: 'job-3f8c9b0e1b6a4c529d0e6a2f6f1c7a11', questions: [] }),
  };
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY', 'TUTOR_PROVIDER', 'EXAM_WRITER']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete process.env.TUTOR_PROVIDER;
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn, args });
    return Response.json((db[fn]?.(args) ?? null) as never);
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
const newUser = () => `user_writer${String(++n).padStart(4, '0')}`;
const profile = { path: 'GCE_OL', subjects: ['ol-math'] };
async function post(who: string, body: unknown) {
  const r = await POST(new Request('http://localhost/api/exams', { method: 'POST', headers: { 'x-forwarded-for': '10.6.6.6', 'content-type': 'application/json', authorization: `Bearer ${await tokenFor(who)}` }, body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}
const createBody = (over: Record<string, unknown> = {}) => ({ action: 'create', clientId: 'ex_job_00001', profile, subjectId: 'ol-math', kind: 'mock', count: 10, minutes: 20, language: 'en', ...over });

describe('/api/exams: writing papers', () => {
  it('plans a paper from the syllabus for one of the student\'s own subjects, the first one free', async () => {
    const who = newUser();
    const r = await post(who, createBody());
    expect(r.status).toBe(200);
    const created = dbCalls.find((c) => c.fn === 'ex_job_create')!;
    expect(created.args.p_user).toBe(who);
    expect(created.args.p_job).toMatchObject({ path: 'GCE_OL', subjectId: 'ol-math', kind: 'mock', questionCount: 10, durationMin: 20, free: true });
    expect(created.args.p_job.blueprint).toHaveLength(2);
    expect(created.args.p_daily).toBe(3);
    expect((await post(who, createBody({ subjectId: 'al-math' }))).status).toBe(400);
    expect((await post(who, createBody({ count: 13 }))).status).toBe(400);
    expect((await post(who, createBody({ kind: 'topics', topics: [] }))).status).toBe(400);
  });

  it('asks for Premium for a second paper in a subject', async () => {
    db.ex_papers_for = () => 1;
    const r = await post(newUser(), createBody());
    expect(r.status).toBe(402);
    expect(r.body.error).toBe('premium_required');
    db.entitlement_get = () => ({ active: true, source: 'manual', expiresAt: null });
    const p = await post(newUser(), createBody());
    expect(p.status).toBe(200);
    expect(dbCalls.filter((c) => c.fn === 'ex_job_create').at(-1)!.args.p_job.free).toBe(false);
  });

  it('writes the claimed batch, stores it, and finishes the paper when the last one is in', async () => {
    const who = newUser();
    let r = await post(who, { action: 'write', job: JOB, profile });
    expect(r.body.done).toBe(1);
    expect(mockWrite).toHaveBeenCalledTimes(1);
    const put = dbCalls.find((c) => c.fn === 'ex_job_put_batch')!;
    expect(put.args).toMatchObject({ p_user: who, p_job: JOB, p_batch: 0, p_dropped: 0 });
    expect(put.args.p_questions).toHaveLength(5);
    db.ex_job_put_batch = () => job({ done: 2, written: 10 });
    r = await post(who, { action: 'write', job: JOB, profile });
    expect(r.body.status).toBe('ready');
    expect(r.body.paperRef).toMatch(/^job-/);
  });

  it('does not write a batch another call is writing', async () => {
    db.ex_job_claim = () => ({ ...job({ done: 1 }), batch: null });
    const r = await post(newUser(), { action: 'write', job: JOB, profile });
    expect(r.body.done).toBe(1);
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('starts an attempt at a stored paper without questions', async () => {
    db.ex_start_stored = () => ({ id: JOB, status: 'in_progress' });
    const r = await post(newUser(), { action: 'start', paper: { ref: 'job-3f8c9b0e1b6a4c529d0e6a2f6f1c7a11' }, mode: 'exam', clientId: 'ex_attempt_01', minutes: 20 });
    expect(r.status).toBe(200);
    expect(dbCalls.at(-1)!.fn).toBe('ex_start_stored');
  });

  it('hands over a stored paper and a job\'s progress', async () => {
    const who = newUser();
    const paper = await GET(new Request('http://localhost/api/exams?view=paper&ref=job-3f8c9b0e1b6a4c529d0e6a2f6f1c7a11', { headers: { 'x-forwarded-for': '10.6.6.6', authorization: `Bearer ${await tokenFor(who)}` } }));
    expect(paper.status).toBe(200);
    expect(dbCalls.at(-1)).toEqual({ fn: 'ex_paper', args: { p_user: who, p_ref: 'job-3f8c9b0e1b6a4c529d0e6a2f6f1c7a11' } });
    const bad = await GET(new Request('http://localhost/api/exams?view=paper&ref=ai-something', { headers: { 'x-forwarded-for': '10.6.6.6', authorization: `Bearer ${await tokenFor(who)}` } }));
    expect(bad.status).toBe(404);
  });

  it('stops writing when the owner pauses it on the server, without a new build', async () => {
    process.env.EXAM_WRITER = 'off';
    const who = newUser();
    expect((await post(who, createBody())).status).toBe(503);
    expect((await post(who, { action: 'write', job: JOB, profile })).status).toBe(503);
    expect(mockWrite).not.toHaveBeenCalled();
  });
});
