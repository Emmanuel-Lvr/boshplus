/**
 * @jest-environment node
 *
 * End to end: the real route handler, signed-in students, and the real SQL on a real Postgres, over HTTP.
 * Skipped unless the local stack is running:   node scripts/backend/local-stack.mjs   then   ROOMS_E2E=1 npx jest rooms-e2e
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSign } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { beforeAll, describe, expect, it } from '@jest/globals';

import { GET, POST } from '@/app/api/room+api';

const RUN = process.env.ROOMS_E2E === '1';
const KEYS_FILE = process.env.STACK_KEYS_FILE ?? join(process.env.TMPDIR ?? '/tmp', 'boshplus-local-stack-keys.json');
const URL_ = `http://127.0.0.1:${process.env.STACK_PORT ?? 8791}`;

const b64 = (v: Buffer | string) => Buffer.from(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let keys: { privatePem: string; publicPem: string; issuer: string; secret: string };

function token(sub: string): string {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ sub, iss: keys.issuer, exp: now + 300, nbf: now - 5 }));
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(keys.privatePem);
  return `${head}.${body}.${b64(sig)}`;
}
const as = (who: string, ip = '10.9.9.9') => ({ authorization: `Bearer ${token(who)}`, 'x-forwarded-for': ip, 'content-type': 'application/json' });
const post = async (who: string, body: unknown) => {
  const r = await POST(new Request('http://localhost/api/room', { method: 'POST', headers: as(who), body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
};
const get = async (who: string, query: string) => {
  const r = await GET(new Request(`http://localhost/api/room?${query}`, { headers: as(who) }));
  return { status: r.status, body: (await r.json()) as any };
};

/** Jest's Expo preset swaps `fetch` for something that cannot reach a local server: this one talks plain HTTP. */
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

(RUN ? describe : describe.skip)('study rooms, end to end on a real database', () => {
  beforeAll(() => {
    global.fetch = nodeFetch as never;
    keys = JSON.parse(readFileSync(KEYS_FILE, 'utf8'));
    Object.assign(process.env, {
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
      SUPABASE_URL: URL_,
      SUPABASE_SECRET_KEY: keys.secret,
      CLERK_JWT_KEY: keys.publicPem,
    });
  });

  it('runs a whole room: make, join, start, cheer, a stranger refused, leave, hand over', async () => {
    const ada = `user_e2e_ada_${Date.now()}`;
    const ben = `user_e2e_ben_${Date.now()}`;
    const cy = `user_e2e_cy_${Date.now()}`;

    const made = await post(ada, { action: 'create', subject: 'ol-math', focusMin: 25, breakMin: 5, rounds: 4 });
    expect(made.status).toBe(200);
    const { id, code } = made.body.room;
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(made.body.room).toMatchObject({ subject: 'ol-math', focusSec: 1500, breakSec: 300, rounds: 4, startedAt: null, owner: true });
    expect(Date.parse(made.body.now)).toBeGreaterThan(Date.now() - 60_000);

    // A friend joins with the code typed any way.
    const joined = await post(ben, { action: 'join', code: ` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} ` });
    expect(joined.status).toBe(200);
    expect(joined.body.room.owner).toBe(false);
    expect(joined.body.room.members).toHaveLength(2);

    // Only the owner starts the timer, and both phones then see the same start.
    expect((await post(ben, { action: 'start', room: id })).status).toBe(403);
    const started = await post(ada, { action: 'start', room: id });
    expect(started.status).toBe(200);
    const seen = await get(ben, `room=${id}`);
    expect(seen.body.room.startedAt).toBe(started.body.room.startedAt);

    // A cheer shows for the other student, and a made-up one is refused.
    expect((await post(ben, { action: 'cheer', room: id, kind: 'fire' })).status).toBe(200);
    const adaView = await get(ada, `room=${id}`);
    expect(adaView.body.room.members.find((m: any) => !m.you)).toMatchObject({ cheer: 'fire' });
    expect((await post(ben, { action: 'cheer', room: id, kind: 'hello' })).status).toBe(400);

    // A student who is not in the room cannot read it or change it.
    expect((await get(cy, `room=${id}`)).status).toBe(404);
    expect((await post(cy, { action: 'stop', room: id })).status).toBe(404);

    // Nobody's id is ever in an answer.
    expect(JSON.stringify([made.body, joined.body, adaView.body])).not.toContain('user_e2e');

    // They can tell which room a student is in.
    expect((await get(ben, 'mine=1')).body.room).toBe(id);

    // The owner leaves: the room passes to Ben, who can now stop it.
    expect((await post(ada, { action: 'leave', room: id })).status).toBe(200);
    expect((await get(ada, 'mine=1')).body.room).toBeNull();
    const after = await get(ben, `room=${id}`);
    expect(after.body.room.owner).toBe(true);
    expect((await post(ben, { action: 'stop', room: id })).body.room.startedAt).toBeNull();

    // The last one out closes it; the code no longer works.
    await post(ben, { action: 'leave', room: id });
    expect((await post(cy, { action: 'join', code })).status).toBe(404);
  });

  it('refuses a full room and keeps a student in one room at a time', async () => {
    const owner = `user_e2e_own_${Date.now()}`;
    const made = await post(owner, { action: 'create', subject: 'general', focusMin: 15, breakMin: 5, rounds: 1 });
    const { code, id } = made.body.room;
    for (let i = 2; i <= 8; i += 1) expect((await post(`user_e2e_m${i}_${Date.now()}`, { action: 'join', code })).status).toBe(200);
    expect((await post(`user_e2e_late_${Date.now()}`, { action: 'join', code })).status).toBe(409);

    const second = await post(owner, { action: 'create', subject: 'general', focusMin: 15, breakMin: 5, rounds: 1 });
    expect(second.body.room.id).not.toBe(id);
    expect((await get(owner, 'mine=1')).body.room).toBe(second.body.room.id);
  });
});
