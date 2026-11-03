/**
 * @jest-environment node
 *
 * End to end: the real route handler, signed-in students, and the real SQL on a real Postgres, over HTTP, in real time.
 * Skipped unless the local stack is running:   node scripts/backend/local-stack.mjs   then   ROOMS_E2E=1 npx jest quiz-rooms-e2e
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSign } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { beforeAll, describe, expect, it } from '@jest/globals';

import { GET, POST } from '@/app/api/study-rooms+api';

const RUN = process.env.ROOMS_E2E === '1';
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
const headers = (who: string) => ({ authorization: `Bearer ${token(who)}`, 'x-forwarded-for': `10.8.${who.length}.1`, 'content-type': 'application/json' });
const post = async (who: string, body: unknown) => {
  const r = await POST(new Request('http://localhost/api/study-rooms', { method: 'POST', headers: headers(who), body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
};
const get = async (who: string, query: string) => {
  const r = await GET(new Request(`http://localhost/api/study-rooms?${query}`, { headers: headers(who) }));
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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Polls like a phone until the room reaches `status`. */
async function until(who: string, room: string, status: string, limitMs = 20_000) {
  const end = Date.now() + limitMs;
  for (;;) {
    const s = await get(who, `view=state&room=${room}`);
    if (s.body.room?.status === status) return s.body;
    if (Date.now() > end) throw new Error(`still ${s.body.room?.status}, wanted ${status}`);
    await sleep(400);
  }
}

(RUN ? describe : describe.skip)('quiz rooms, end to end on a real database', () => {
  beforeAll(() => {
    global.fetch = nodeFetch as never;
    keys = JSON.parse(readFileSync(KEYS_FILE, 'utf8'));
    Object.assign(process.env, { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: keys.secret, CLERK_JWT_KEY: keys.publicPem });
  });

  it('plays a whole private game: code, password, the last place, answers, reveals, podium, rewards once, history', async () => {
    const stamp = Date.now();
    const ada = `user_e2e_ada_${stamp}`;
    const ben = `user_e2e_ben_${stamp}`;
    const cy = `user_e2e_cy_${stamp}`;
    const q = (p: string, correct: number) => ({ prompt: p, options: ['one', 'two', 'three'], correct, explanation: `Because ${p}` });
    const made = await post(ada, {
      action: 'create',
      settings: { name: 'E2E night', visibility: 'private', mode: 'classic', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'mixed', language: 'en', timePerQuestion: 10, maxPlayers: 2, source: 'custom', password: 'sesame', questions: [q('Question 1', 0), q('Question 2', 1), q('Question 3', 2)] },
    });
    expect(made.body.error ? made.body : 200).toBe(200);
    const { id, code } = made.body.room;
    expect(code).toMatch(/^BOSH-[A-Z0-9]{4}$/);

    expect((await post(ben, { action: 'join', code, password: 'nope' })).body.error).toBe('wrong_password');
    const joined = await post(ben, { action: 'join', code: code.toLowerCase(), password: 'sesame' });
    expect(joined.status).toBe(200);
    // The room holds two: the third student is told it is full.
    expect((await post(cy, { action: 'join', code, password: 'sesame' })).body.error).toBe('full');
    expect((await post(ben, { action: 'start', room: id })).status).toBe(403);

    expect((await post(ada, { action: 'start', room: id })).body.room.status).toBe('countdown');
    for (let i = 0; i < 3; i += 1) {
      const open = await until(ben, id, 'question');
      expect(open.question.index).toBe(i);
      expect(open.question).not.toHaveProperty('correct');
      await post(ada, { action: 'answer', room: id, index: i, choice: i });
      const again = await post(ada, { action: 'answer', room: id, index: i, choice: (i + 1) % 3 });
      expect(again.body.already).toBe(true);
      expect(again.body.question.yourChoice).toBe(i);
      await post(ben, { action: 'answer', room: id, index: i, choice: (i + 1) % 3 });
      const reveal = await until(ben, id, 'results');
      expect(reveal.reveal.correct).toBe(i);
      expect(reveal.reveal.you.correct).toBe(false);
    }
    const done = await until(ada, id, 'finished');
    expect(done.final.standings.map((s: any) => [s.name, s.rank, s.correct])).toEqual([
      ['Student', 1, 3],
      ['Student', 2, 0],
    ]);
    expect(JSON.stringify(done)).not.toContain(ada);

    const rewards = await get(ada, 'view=rewards');
    const ids = rewards.body.unclaimed.map((r: any) => r.id);
    expect(rewards.body.unclaimed.find((r: any) => r.kind === 'game').xp).toBe(10 + 6 + 15);
    expect((await post(ada, { action: 'ack', ids })).body.claimed).toBe(ids.length);
    expect((await post(ada, { action: 'ack', ids })).body.claimed).toBe(0);

    const history = await get(ben, 'view=history');
    expect(history.body.games[0]).toMatchObject({ name: 'E2E night', rank: 2, players: 2 });
    const review = await get(ben, `view=game&session=${history.body.games[0].sessionId}`);
    expect(review.body.game.questions.map((x: any) => [x.choice, x.correct])).toEqual([[1, 0], [2, 1], [0, 2]]);
  }, 90_000);
});
