/**
 * @jest-environment node
 *
 * End to end: the real /api/exams route, signed-in test students, and the real SQL of 0017-0019 on a real Postgres, over
 * HTTP. Only the AI is replaced (by SYNTHETIC questions). Skipped unless the local stack is running:
 *   node scripts/backend/local-stack.mjs   then   EXAM_E2E=1 npx jest exam-e2e
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSign } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { beforeAll, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/exams+api';
import type { PracticeQuestion } from '@/server/practice';

jest.mock('@/server/exam-writer', () => {
  const actual = jest.requireActual<typeof import('@/server/exam-writer')>('@/server/exam-writer');
  // Two topics in five questions each, one thrown out by the "checks" in every batch and written again.
  const q = (topic: string, i: number): PracticeQuestion => ({ prompt: `SYNTHETIC ${topic} ${i} ${Math.random()}?`, options: ['A', 'B', 'C', 'D'], correct: i % 4, explanation: 'Because.', hint: 'Think.', verified: true });
  return { ...actual, writeBatch: async (_p: unknown, _s: unknown, batch: { topic: string; count: number }) => ({ questions: Array.from({ length: batch.count }, (_, i) => q(batch.topic, i)), dropped: 1, replaced: 1 }) };
});


const RUN = process.env.EXAM_E2E === '1';
const KEYS_FILE = process.env.STACK_KEYS_FILE ?? join(process.env.TMPDIR ?? '/tmp', 'boshplus-local-stack-keys.json');
const URL_ = `http://127.0.0.1:${process.env.STACK_PORT ?? 8791}`;

const b64 = (v: Buffer | string) => Buffer.from(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let keys: { privatePem: string; publicPem: string; issuer: string; secret: string };
function token(sub: string): string {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ sub, iss: keys.issuer, exp: now + 300, nbf: now - 5 }));
  return `${head}.${body}.${b64(createSign('RSA-SHA256').update(`${head}.${body}`).sign(keys.privatePem))}`;
}
const headers = (who: string) => ({ authorization: `Bearer ${token(who)}`, 'x-forwarded-for': `10.9.${who.length}.1`, 'content-type': 'application/json' });
const post = async (who: string, body: unknown) => {
  const r = await POST(new Request('http://localhost/api/exams', { method: 'POST', headers: headers(who), body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
};
const get = async (who: string, query: string) => {
  const r = await GET(new Request(`http://localhost/api/exams?${query}`, { headers: headers(who) }));
  return { status: r.status, body: (await r.json()) as any };
};
function nodeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { method: init.method ?? 'GET', headers: init.headers as Record<string, string> }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(new Response(Buffer.concat(chunks).toString('utf8'), { status: res.statusCode ?? 500 })));
    });
    req.on('error', reject);
    if (init.body) req.write(init.body as string);
    req.end();
  });
}

const paper = (ref: string) => ({ ref, source: 'ai', path: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', label: 'Practice Paper 1', durationMin: 10 });
const questions = Array.from({ length: 4 }, (_, i) => ({ ref: `q${i}`, prompt: `SYNTHETIC ${i}?`, options: ['A', 'B', 'C', 'D'], correct: i, explanation: 'Because.' }));
const profile = { path: 'GCE_OL', subjects: ['ol-math'] };

(RUN ? describe : describe.skip)('the Exam Centre, end to end on a real database', () => {
  beforeAll(() => {
    global.fetch = nodeFetch as never;
    keys = JSON.parse(readFileSync(KEYS_FILE, 'utf8'));
    Object.assign(process.env, { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: keys.secret, CLERK_JWT_KEY: keys.publicPem, GEMINI_API_KEY: 'e2e-not-used' });
    delete process.env.TUTOR_PROVIDER;
  });

  it('sits a paper on a bad connection: one attempt for two starts, the newest answer kept, marked once, private', async () => {
    const stamp = Date.now();
    const ada = `user_e2e_ada_${stamp}`;
    const ben = `user_e2e_ben_${stamp}`;
    const ref = `ai-GCE_OL-ol-math-${stamp.toString(36)}`;
    const clientId = `ex_e2e_${stamp}`;

    const a = await post(ada, { action: 'start', paper: paper(ref), questions, mode: 'exam', clientId, minutes: 10 });
    expect(a.status).toBe(200);
    // The reply was lost: the phone starts again with the same id and gets the same attempt.
    const again = await post(ada, { action: 'start', paper: paper(ref), questions, mode: 'exam', clientId, minutes: 10 });
    expect(again.body.id).toBe(a.body.id);
    expect(Date.parse(a.body.deadlineAt) - Date.parse(a.body.serverNow)).toBeGreaterThan(9 * 60_000);
    expect(JSON.stringify(a.body)).not.toContain('"correct"');

    // A newer batch arrives before an older one.
    await post(ada, { action: 'save', attempt: a.body.id, answers: [{ idx: 0, choice: 0, flagged: false, seq: 4 }, { idx: 1, choice: 1, flagged: true, seq: 5 }] });
    const late = await post(ada, { action: 'save', attempt: a.body.id, answers: [{ idx: 0, choice: 3, flagged: false, seq: 2 }] });
    expect(late.body.saved).toBe(0);

    // Another student cannot see or touch it.
    expect((await get(ben, `view=attempt&id=${a.body.id}`)).status).toBe(404);
    expect((await post(ben, { action: 'submit', attempt: a.body.id, answers: [] })).status).toBe(404);

    // Handed in twice (a double tap, a retry): one result.
    const first = await post(ada, { action: 'submit', attempt: a.body.id, answers: [{ idx: 2, choice: 0, flagged: false, seq: 6 }] });
    const second = await post(ada, { action: 'submit', attempt: a.body.id, answers: [{ idx: 3, choice: 3, flagged: false, seq: 7 }] });
    expect(first.body.result).toMatchObject({ score: 2, max: 4, right: 2, wrong: 1, blank: 1 });
    expect(second.body.result.score).toBe(2);
    expect((await get(ada, 'view=history')).body.items.map((h: any) => h.id)).toContain(a.body.id);
    expect((await get(ben, 'view=history')).body.items).toEqual([]);

    // The same paper with a changed answer key is refused.
    const changed = questions.map((q, i) => (i === 0 ? { ...q, correct: 3 } : q));
    expect((await post(ada, { action: 'start', paper: paper(ref), questions: changed, mode: 'learning', clientId: `${clientId}_b` })).status).toBe(409);
  });

  it('has Ollie write a paper batch by batch, keeps it fixed, and marks it by topic; a second paper needs Premium', async () => {
    const stamp = Date.now();
    const cleo = `user_e2e_cleo_${stamp}`;
    const job = await post(cleo, { action: 'create', clientId: `job_e2e_${stamp}`, profile, subjectId: 'ol-math', kind: 'mock', count: 10, minutes: 20, language: 'en' });
    expect(job.status).toBe(200);
    expect(job.body).toMatchObject({ status: 'writing', batches: 2, free: true });

    let snap = job.body;
    for (let i = 0; i < 4 && snap.status === 'writing'; i++) snap = (await post(cleo, { action: 'write', job: job.body.id, profile })).body;
    expect(snap).toMatchObject({ status: 'ready', written: 10, replaced: 2, dropped: 2 });

    const stored = await get(cleo, `view=paper&ref=${snap.paperRef}`);
    expect(stored.body.questions).toHaveLength(10);
    expect(new Set(stored.body.questions.map((q: any) => q.topic)).size).toBe(2);
    expect((await get(`user_e2e_dan_${stamp}`, `view=paper&ref=${snap.paperRef}`)).status).toBe(404);

    const attempt = await post(cleo, { action: 'start', paper: { ref: snap.paperRef }, mode: 'learning', clientId: `ex_e2e_stored_${stamp}` });
    expect(attempt.body.count).toBe(10);
    const answers = stored.body.questions.map((q: any, idx: number) => ({ idx, choice: q.correct, flagged: false, seq: idx + 1 }));
    const result = await post(cleo, { action: 'submit', attempt: attempt.body.id, answers });
    expect(result.body.result.score).toBe(10);
    expect(result.body.result.topics).toHaveLength(2);

    const more = await post(cleo, { action: 'create', clientId: `job_e2e_${stamp}_2`, profile, subjectId: 'ol-math', kind: 'mock', count: 10, minutes: 20, language: 'en' });
    expect(more.status).toBe(402);
  });

  it('takes a report once per paper and reason, and shows it to the owner only', async () => {
    const stamp = Date.now();
    const eve = `user_e2e_eve_${stamp}`;
    const ref = `pp_e2e_${stamp}`;
    expect((await post(eve, { action: 'report', source: 'official', ref, reason: 'missing_pages', note: 'Page 4 is blank', title: 'SYNTHETIC paper' })).body).toEqual({ ok: true, already: false });
    expect((await post(eve, { action: 'report', source: 'official', ref, reason: 'missing_pages' })).body).toEqual({ ok: true, already: true });
    expect((await get(eve, 'view=reports')).status).toBe(403);
    const owner = `user_e2e_owner_${stamp}`;
    process.env.ADMIN_USER_IDS = owner;
    try {
      const open = (await get(owner, 'view=reports')).body.items.find((r: any) => r.ref === ref);
      expect(open).toMatchObject({ students: 1, notes: ['Page 4 is blank'] });
      expect((await post(owner, { action: 'resolve', source: 'official', ref, reason: 'missing_pages' })).body).toEqual({ resolved: 1 });
    } finally {
      delete process.env.ADMIN_USER_IDS;
    }
  });
});
