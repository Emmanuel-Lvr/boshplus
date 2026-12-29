/**
 * @jest-environment node
 *
 * "Invite a friend" and Mock Exam Day from the phone's code to the database and back: the real client, the real routes, real signed
 * tokens, and the real SQL on an in-process Postgres (scripts/backend/pg-child.mjs). Only the network between them is replaced.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET as inviteGet, POST as invitePost } from '@/app/api/invite+api';
import { GET as mockGet, POST as mockPost } from '@/app/api/mock+api';
import { createInviteApi } from '@/invite/api';
import { claimWeek, refreshInvites, useInvite } from '@/invite/store';
import { createMockApi } from '@/mock/api';
import { currentPaper, deskOf, myPapers, phaseOf, stageOf } from '@/mock/rules';
import { serverNow, useMock } from '@/mock/store';
import { fetchResult, openPaper, refreshDay, syncSit } from '@/mock/sync';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';

jest.setTimeout(60_000);

const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const enc = new TextEncoder();
const b64 = (v: string | ArrayBuffer) => Buffer.from(typeof v === 'string' ? enc.encode(v) : new Uint8Array(v)).toString('base64url');

type Reply = { id: number; rows?: any[]; error?: string };
let child: ChildProcess;
let calls = 0;
const waiting = new Map<number, (r: Reply) => void>();
const ask = (sql: string, params?: unknown[]) =>
  new Promise<{ rows: any[] }>((resolve, reject) => {
    const id = ++calls;
    waiting.set(id, (r) => (r.error ? reject(new Error(r.error)) : resolve({ rows: r.rows ?? [] })));
    child.send({ id, sql, params });
  });
const db = { query: (sql: string, params: unknown[] = []) => ask(sql, params), exec: (sql: string) => ask(sql) };
let privateKey: CryptoKey;
const seen: string[] = [];

async function tokenFor(sub: string) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'k1' }));
  const body = b64(JSON.stringify({ sub, iss: 'https://clerk.example.com', exp: now + 300, nbf: now - 5 }));
  return `${head}.${body}.${b64(await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, privateKey, enc.encode(`${head}.${body}`)))}`;
}

/** What PostgREST does with a call from our server: named arguments, each cast to the type the function asks for. */
async function postgrest(url: string, init?: RequestInit): Promise<Response> {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
  const meta = await db.query("select proargnames as names, string_to_array(oidvectortypes(proargtypes), ', ') as types from pg_proc where proname = $1", [fn]);
  if (meta.rows.length === 0) return Response.json({ code: 'PGRST202', message: `no function ${fn}` }, { status: 404 });
  const { names, types } = meta.rows[0] as { names: string[]; types: string[] };
  const keys = Object.keys(args);
  const type = (k: string) => types[names.indexOf(k)];
  const values = keys.map((k) => (type(k) === 'jsonb' && args[k] !== null ? JSON.stringify(args[k]) : args[k]));
  try {
    const r = await db.query(`select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${type(k)}`).join(', ')}) as r`, values);
    return Response.json(r.rows[0].r ?? null);
  } catch (error) {
    return Response.json({ message: String((error as Error).message) }, { status: 400 });
  }
}

/** One student's phone: its own install id, its own login, calls that reach the routes directly. */
function phone(user: string | null, device: string) {
  const net = { up: true };
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    if (!net.up) throw new TypeError('Network request failed');
    const headers = { ...(init.headers as Record<string, string>), 'x-bosh-client': device };
    const request = new Request(`http://localhost${url}`, { ...init, headers });
    const post = init.method === 'POST';
    const route = url.startsWith('/api/invite') ? (post ? invitePost : inviteGet) : post ? mockPost : mockGet;
    const response = await route(request);
    seen.push(await response.clone().text());
    return response;
  }) as unknown as typeof fetch;
  const token = async () => (user ? tokenFor(user) : null);
  return { net, invite: createInviteApi(token, fetchImpl), mock: createMockApi(token, fetchImpl) };
}

const put = (user: string, key: string, data: unknown) =>
  db.query('insert into public.user_data (user_id, key, data) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set data = excluded.data', [user, key, JSON.stringify(data)]);
const dayAt = (n: number) => new Date(Date.now() + 3600_000 + n * 86400_000).toISOString().slice(0, 10);

const saved: Record<string, string | undefined> = {};
beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  privateKey = pair.privateKey;
  const pem = `-----BEGIN PUBLIC KEY-----\n${Buffer.from(await crypto.subtle.exportKey('spki', pair.publicKey)).toString('base64')}\n-----END PUBLIC KEY-----`;
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  global.fetch = postgrest as never;
  child = fork(join(__dirname, '../../scripts/backend/pg-child.mjs'), [], { execArgv: [] });
  await new Promise<void>((ready) => {
    waiting.set(0, () => ready());
    child.on('message', (m: Reply) => {
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
    });
  });
});
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  child.kill();
});
beforeEach(() => {
  seen.length = 0;
  useInvite.getState().reset();
  useMock.getState().reset();
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } as never });
});

describe('Invite a friend, from phone to database', () => {
  it('a code typed before sign-up is handed in after it, and the first lesson opens the gift for both', async () => {
    await put('user_ada', 'profile', { name: 'Ada Ngum', avatar: 'avatar-coder' });
    const ada = phone('user_ada', 'ada-phone-00000001');
    const { code } = await ada.invite.state();
    expect(code).toMatch(/^ADA-[2-9A-Z]{4}$/);

    // Bih has no account yet: looking the code up works, and says a first name only.
    const early = phone(null, 'bih-phone-00000001');
    expect(await early.invite.lookup(code.toLowerCase())).toEqual({ name: 'Ada', avatar: 'avatar-coder' });
    expect(await early.invite.lookup('ZZZ-2222')).toBeNull();
    useInvite.getState().setPending({ code, name: 'Ada', avatar: null });

    // The account exists now, but the first try has no signal: the code waits.
    await put('user_bih', 'profile', { name: 'Bih', avatar: null });
    const bih = phone('user_bih', 'bih-phone-00000001');
    bih.net.up = false;
    expect(await refreshInvites(bih.invite)).toBe('offline');
    expect(useInvite.getState().pending?.code).toBe(code);
    bih.net.up = true;
    expect(await refreshInvites(bih.invite)).toBe('updated');
    expect(useInvite.getState().pending).toBeNull();
    expect(useInvite.getState().state?.gift).toMatchObject({ name: 'Ada', status: 'waiting' });
    expect((await ada.invite.state()).friends).toMatchObject([{ name: 'Bih', status: 'waiting', paid: false }]);

    await put('user_bih', 'progress', { lessonsDone: ['l1'], daily: { [dayAt(0)]: { xp: 20 } } });
    expect((await ada.invite.state()).friends).toMatchObject([{ status: 'done', paid: true }]);
    await refreshInvites(bih.invite);
    expect(useInvite.getState().state?.gift?.status).toBe('done');
    expect(useInvite.getState().state?.weeks).toHaveLength(1);

    // Nothing the phones were told names an account or a surname.
    expect(seen.join('\n')).not.toMatch(/user_|Ngum/);
  });

  it('says why a code was refused, and pays the XP of a shared week once', async () => {
    const eve = phone('user_eve1', 'eve-phone-00000001');
    useInvite.getState().setPending({ code: 'QQQ-2222', name: 'Nobody', avatar: null });
    await refreshInvites(eve.invite);
    expect(useInvite.getState()).toMatchObject({ pending: null, problem: 'unknown' });

    const daily = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [dayAt(i), { xp: 5 }]));
    for (const u of ['user_ada', 'user_bih']) await put(u, 'progress', { lessonsDone: ['l1'], daily });
    const ada = phone('user_ada', 'ada-phone-00000001');
    await refreshInvites(ada.invite);
    const week = useInvite.getState().state!.weeks[0];
    expect(week.shared).toBe(5);
    const before = useUserStore.getState().totalXp;
    expect(await claimWeek(week.id, ada.invite)).toBe(50);
    expect(await claimWeek(week.id, ada.invite)).toBe(0);
    expect(useUserStore.getState().totalXp - before).toBe(50);
  });

  it('needs a login for everything but the lookup', async () => {
    await expect(phone(null, 'nobody-phone-000001').invite.state()).rejects.toMatchObject({ status: 401 });
    expect((await inviteGet(new Request('http://localhost/api/invite'))).status).toBe(401);
  });
});

describe('Mock Exam Day, from phone to database', () => {
  const questions = [0, 1, 2, 3, 4, 5].map((i) => ({ prompt: `SYNTHETIC ${i}: √x ?`, options: ['a', 'b', 'c', 'd'], correct: i % 4, topic: i < 3 ? 'Algebra' : 'Vectors', explanation: `Because ${i}.` }));
  const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
  const load = () =>
    db.query('select public.mock_load($1::jsonb)', [
      JSON.stringify({
        id: 'al-april-2027', path: 'GCE_AL', day: dayAt(0), resultsAt: minutes(3000), status: 'open', rankMin: 2,
        papers: [{ subjectId: 'al-math', subject: 'Mathematics', subjectFr: 'Mathématiques', startsAt: minutes(60), minutes: 90, questions }],
      }),
    ]);
  /** Moves the hours of the day so the paper started `ago` minutes ago. */
  const startedAgo = (ago: number) =>
    db.exec(`do $$ declare d interval; begin select now() - interval '${ago} minutes' - starts_at into d from public.mock_papers;
      update public.mock_papers set starts_at = starts_at + d; update public.mock_events set results_at = results_at + d;
      update public.mock_sits set opened_at = opened_at + d, deadline = deadline + d, finished_at = finished_at + d, received_at = received_at + d, saved_at = saved_at + d; end $$;`);

  it('books, saves the locked paper, opens it at the hour, survives a lost signal, and gives a private rank', async () => {
    await load();
    const bih = phone('user_bih', 'bih-phone-00000001');
    const day = (await bih.mock.day('GCE_AL'))!;
    const paper = day.papers[0].id;
    await bih.mock.book(day.id, [paper], false);

    const ada = phone('user_ada', 'ada-phone-00000001');
    expect(await refreshDay(ada.mock)).toBe('ok');
    expect(stageOf(useMock.getState().day!, serverNow())).toBe('open');
    await ada.mock.book(day.id, [paper], true);
    await refreshDay(ada.mock);
    const mine = useMock.getState().day!;
    expect(deskOf(mine.seat!.seat)).toEqual({ room: 1, desk: 2, index: 1 });
    expect(myPapers(mine).map((p) => p.subject)).toEqual(['Mathematics']);
    // The paper is on the phone, and unreadable.
    const pack = useMock.getState().packs[paper];
    expect(Buffer.from(pack.data, 'hex').toString('utf8')).not.toContain('SYNTHETIC');
    expect(await openPaper(paper, false, ada.mock)).toBe('early');

    await startedAgo(2);
    ada.net.up = false;
    expect(await openPaper(paper, false, ada.mock)).toBe('offline');
    ada.net.up = true;
    expect(await openPaper(paper, false, ada.mock)).toBe('opened');
    expect(useMock.getState().sits[paper].questions[0].prompt).toBe('SYNTHETIC 0: √x ?');
    await refreshDay(ada.mock);
    expect(currentPaper(useMock.getState().day!, serverNow(), useMock.getState().sits)?.id).toBe(paper);

    // Answers with no signal stay on the phone, then all go at once.
    ada.net.up = false;
    for (let i = 0; i < 5; i++) useMock.getState().choose(paper, i, i % 4);
    useMock.getState().choose(paper, 5, 0);
    expect(await syncSit(paper, ada.mock)).toBe('offline');
    ada.net.up = true;
    useMock.getState().finish(paper);
    expect(await syncSit(paper, ada.mock)).toBe('ok');
    const sit = useMock.getState().sits[paper];
    expect(sit).toMatchObject({ status: 'finished', ranked: true, synced: sit.seq });
    expect(sit.receivedAt).toBeGreaterThan(0);
    expect(phaseOf(mine.papers[0], serverNow(), sit)).toBe('done');
    // Handed in: nothing can change any more.
    useMock.getState().choose(paper, 0, 3);
    expect(useMock.getState().sits[paper].answers[0]).toBe(0);
    expect(await fetchResult(paper, ada.mock)).toBe('not_yet');

    // Bih opens it on one phone, then carries on with another.
    useMock.getState().reset();
    await refreshDay(bih.mock);
    await openPaper(paper, false, bih.mock);
    useMock.getState().choose(paper, 0, 0);
    await syncSit(paper, bih.mock);
    useMock.getState().reset();
    await refreshDay(bih.mock);
    await openPaper(paper, false, bih.mock);
    expect(useMock.getState().sits[paper].answers[0]).toBe(0);
    useMock.getState().finish(paper);
    await syncSit(paper, bih.mock);

    // Nobody was told a right answer or an explanation so far.
    expect(seen.join('\n')).not.toMatch(/"correct"|Because/);

    await startedAgo(4000);
    expect(await fetchResult(paper, bih.mock)).toBe('ok');
    const r = useMock.getState().results[paper];
    expect(r).toMatchObject({ score: 1, max: 6, rank: 2, students: 2, betterThan: 0 });
    expect(r.everyone?.top.map((x) => x.name)).toEqual(['Ada', null]);
    expect(r.wrong).toHaveLength(5);
    expect(seen.join('\n')).not.toMatch(/user_/);
  });

  it('shows nothing once the day is called off, and refuses strangers and badly made requests', async () => {
    await db.exec("update public.mock_events set status = 'cancelled'");
    expect(await phone('user_eve1', 'eve-phone-00000001').mock.day('GCE_AL')).toBeNull();
    const headers = { authorization: `Bearer ${await tokenFor('user_eve1')}` };
    const bad = await mockPost(new Request('http://localhost/api/mock', { method: 'POST', headers, body: JSON.stringify({ action: 'save', paper: 'x' }) }));
    expect(bad.status).toBe(400);
    expect((await mockGet(new Request('http://localhost/api/mock?path=GCE_AL'))).status).toBe(401);
  });
});
