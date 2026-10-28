/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/papers+api';
import { linkSeconds, parseLibraryFilters, shapePaper } from '@/server/papers';

// All papers here are SYNTHETIC test data.

const enc = new TextEncoder();
const b64url = (s: string | ArrayBuffer) => {
  const bytes = typeof s === 'string' ? enc.encode(s) : new Uint8Array(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const ISSUER = 'https://clerk.example.com';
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

const ENV = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  SUPABASE_URL: 'https://db.example.test/',
  SUPABASE_SECRET_KEY: 'sb_secret_testkey',
};
const KEYS = [...Object.keys(ENV), 'CLERK_JWT_KEY', 'PAPERS_LINK_SECONDS', 'PAPERS_BUCKET'];
const saved: Record<string, string | undefined> = {};
const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
let calls: { url: string; body: any; headers: Record<string, string> }[];
let premium = false;
let signStatus = 200;
let logFails = false;

const summary = (id: string, extra: Record<string, unknown> = {}) => ({
  id, academicPath: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', subjectCode: '0570', specialtyIds: [], year: 2099, session: 'June',
  paperNumber: '1', kind: 'question_paper', language: 'en', title: 'SYNTHETIC Mathematics Paper 1', description: null, pages: 8, bytes: 120000,
  md5: 'a'.repeat(32), access: 'premium', version: 1, publishedAt: '2099-01-01T00:00:00Z', enhanced: false, ...extra,
});
const PAPERS: Record<string, any> = {
  pp_ol_free: { paper: summary('pp_ol_free', { access: 'free' }), storagePath: 'papers/ol_free.pdf' },
  pp_ol_premium: { paper: summary('pp_ol_premium'), storagePath: 'papers/ol_premium.pdf' },
  pp_ol_enhanced: { paper: summary('pp_ol_enhanced', { access: 'free', enhanced: true }), storagePath: 'enhanced/v1/GCE_Ordinary_Level/Mathematics/2099/GCE_OL_Mathematics_2099_BoshPlus.pdf' },
  pp_ol_sneaky: { paper: summary('pp_ol_sneaky', { access: 'free' }), storagePath: 'enhanced/v1/../../papers/ol_premium.pdf' },
};

beforeEach(() => {
  calls = [];
  premium = false;
  signStatus = 200;
  logFails = false;
  for (const k of KEYS) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete process.env.PAPERS_LINK_SECONDS;
  delete process.env.PAPERS_BUCKET;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push({ url, body, headers: init?.headers as Record<string, string> });
    if (url.includes('/storage/v1/object/sign/')) {
      return signStatus === 200 ? Response.json({ signedURL: `/object/sign/${url.split('/object/sign/')[1]}?token=t0k` }) : new Response('{"error":"not found"}', { status: signStatus });
    }
    const fn = url.split('/rpc/')[1];
    if (fn === 'entitlement_get') return Response.json(premium ? { active: true, plan: 'premium', source: 'manual', expiresAt: null } : { active: false });
    if (fn === 'paper_facets') return Response.json({ total: 2, subjects: [{ id: 'ol-math', name: 'Mathematics', code: '0570', papers: 2 }], years: [2099], kinds: ['question_paper', 'nonsense'], languages: ['en'] });
    if (fn === 'paper_search') return Response.json({ items: [summary('pp_ol_free', { access: 'free', storagePath: 'papers/leak.pdf' }), { id: '../bad', academicPath: 'GCE_OL' }], next: { y: 2099, id: 'pp_ol_free' } });
    if (fn === 'paper_get') return Response.json(body.p_path === 'GCE_OL' ? (PAPERS[body.p_id] ?? null) : null);
    if (fn === 'paper_check') return Response.json(body.p_ids.map((id: string) => (PAPERS[id] ? { id, status: 'published', version: 2, md5: 'b'.repeat(32), access: 'free' } : { id, status: 'gone' })));
    if (fn === 'paper_log_download') return logFails ? new Response('no', { status: 500 }) : Response.json(null);
    return new Response('unknown', { status: 404 });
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
const newUser = () => `user_pp${String(++n).padStart(5, '0')}`;
async function get(query: string, who: string | null = newUser()) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.5.5.5' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request(`http://localhost/api/papers?${query}`, { headers }));
  return { status: r.status, body: (await r.json()) as any };
}
async function post(body: unknown, who: string | null = newUser()) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.5.5.6', 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await POST(new Request('http://localhost/api/papers', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}
const rpcCalls = () => calls.filter((c) => c.url.includes('/rpc/')).map((c) => ({ fn: c.url.split('/rpc/')[1], args: c.body }));

describe('what a student may send', () => {
  it('keeps only known, well-formed filters', () => {
    const f = parseLibraryFilters(new URLSearchParams('subject=ol-math&specialty=hnd-software-engineering&year=2023&yearFrom=2025&yearTo=2020&kind=marking_scheme&language=fr&access=free&paperNumber=2&session=%20June%0A&q=%20circle%20theorems&evil=1'));
    expect(f).toEqual({ subject: 'ol-math', specialty: 'hnd-software-engineering', year: 2023, yearFrom: 2020, yearTo: 2025, kind: 'marking_scheme', language: 'fr', access: 'free', paperNumber: '2', session: 'June', q: 'circle theorems' });
    expect(parseLibraryFilters(new URLSearchParams("subject=x';drop&specialty=../etc&kind=all&language=de&access=paid&year=99&paperNumber=1;2"))).toEqual({});
    expect(parseLibraryFilters(new URLSearchParams(`q=${'a'.repeat(300)}`)).q).toHaveLength(100);
  });

  it('only passes on well-formed published papers, and never a storage path', () => {
    expect(shapePaper(summary('pp_x_1', { storagePath: 'papers/x.pdf' }))).not.toHaveProperty('storagePath');
    expect(shapePaper({ ...summary('pp_x_1'), academicPath: 'MARS' })).toBeNull();
    expect(shapePaper({ ...summary('pp_x_1'), md5: 'nope' })).toBeNull();
    expect(shapePaper({ ...summary('pp_x_1'), bytes: 0 })).toBeNull();
    expect(shapePaper({ ...summary('pp_x_1'), kind: 'weird' })?.kind).toBe('question_paper');
  });

  it('keeps download links short-lived', () => {
    expect(linkSeconds({})).toBe(900);
    expect(linkSeconds({ PAPERS_LINK_SECONDS: '120' })).toBe(120);
    expect(linkSeconds({ PAPERS_LINK_SECONDS: '999999' })).toBe(900);
    expect(linkSeconds({ PAPERS_LINK_SECONDS: '5' })).toBe(900);
  });
});

describe('GET /api/papers', () => {
  it('needs a login and a valid path', async () => {
    expect((await get('view=facets&path=GCE_OL', null)).status).toBe(401);
    expect((await get('view=facets')).status).toBe(400);
    expect((await get('view=facets&path=gce_ol')).status).toBe(400);
    expect((await get('view=nope&path=GCE_OL')).status).toBe(400);
  });

  it('says plainly when the server is not set up', async () => {
    delete process.env.SUPABASE_URL;
    expect((await get('view=facets&path=GCE_OL')).body.error).toBe('not_configured');
  });

  it('lists facets for the path, dropping unknown kinds', async () => {
    const r = await get('view=facets&path=GCE_OL');
    expect(r.status).toBe(200);
    expect(r.body.kinds).toEqual(['question_paper']);
    expect(rpcCalls()).toEqual([{ fn: 'paper_facets', args: { p_path: 'GCE_OL' } }]);
  });

  it('lists a page for the path with clean filters, and strips anything unsafe', async () => {
    const r = await get('view=papers&path=GCE_OL&subject=ol-math&q=algebra&limit=999&cursor=bogus***');
    expect(r.status).toBe(200);
    expect(r.body.items.map((p: any) => p.id)).toEqual(['pp_ol_free']);
    expect(JSON.stringify(r.body)).not.toContain('papers/leak.pdf');
    expect(typeof r.body.next).toBe('string');
    expect(rpcCalls()).toEqual([{ fn: 'paper_search', args: { p_path: 'GCE_OL', p_filters: { subject: 'ol-math', q: 'algebra' }, p_limit: 50, p_cursor: null } }]);
    await get(`view=papers&path=GCE_OL&cursor=${r.body.next}`);
    expect(rpcCalls().at(-1)!.args.p_cursor).toEqual({ y: 2099, id: 'pp_ol_free' });
    expect(rpcCalls().at(-1)!.args.p_limit).toBe(20);
  });

  it('checks downloaded papers, ignoring malformed ids', async () => {
    const r = await get('view=check&path=GCE_OL&ids=pp_ol_free,pp_gone_1,../x');
    expect(r.body.items).toEqual([{ id: 'pp_ol_free', status: 'published', version: 2, md5: 'b'.repeat(32), access: 'free' }, { id: 'pp_gone_1', status: 'gone' }]);
    expect((await get(`view=check&path=GCE_OL&ids=${Array.from({ length: 501 }, (_, i) => `pp_a_${i}`).join(',')}`)).status).toBe(400);
  });

  it('turns a database without 0014 into a clear "not available yet"', async () => {
    mockFetch.mockImplementation(async () => new Response('{"code":"PGRST202"}', { status: 404 }));
    const r = await get('view=facets&path=GCE_OL');
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('not_configured');
  });
});

describe('POST /api/papers (download link)', () => {
  it('gives a signed link to a free paper without Premium, and logs it', async () => {
    const who = newUser();
    const r = await post({ path: 'GCE_OL', paperId: 'pp_ol_free' }, who);
    expect(r.status).toBe(200);
    expect(r.body.url).toBe('https://db.example.test/storage/v1/object/sign/boshplus-papers/papers/ol_free.pdf?token=t0k');
    expect(Date.parse(r.body.expiresAt) - Date.now()).toBeGreaterThan(850_000);
    expect(r.body.paper).toMatchObject({ id: 'pp_ol_free', md5: 'a'.repeat(32), bytes: 120000 });
    expect(r.body.paper.storagePath).toBeUndefined();
    const sign = calls.find((c) => c.url.includes('/object/sign/'))!;
    expect(sign.body).toEqual({ expiresIn: 900 });
    expect(sign.headers.apikey).toBe('sb_secret_testkey');
    expect(rpcCalls().map((c) => c.fn)).toEqual(['paper_get', 'paper_log_download']);
    expect(rpcCalls()[1].args).toEqual({ p_user: who, p_paper: 'pp_ol_free' });
  });

  it('refuses a Premium paper without Premium, and gives no link', async () => {
    const r = await post({ path: 'GCE_OL', paperId: 'pp_ol_premium' });
    expect(r.status).toBe(402);
    expect(r.body.error).toBe('premium_required');
    expect(calls.some((c) => c.url.includes('/object/sign/'))).toBe(false);
  });

  it('gives a Premium paper to a Premium student', async () => {
    premium = true;
    const r = await post({ path: 'GCE_OL', paperId: 'pp_ol_premium' });
    expect(r.status).toBe(200);
    expect(r.body.url).toContain('papers/ol_premium.pdf');
  });

  it('treats another path\'s paper, or an unknown one, as not found', async () => {
    expect((await post({ path: 'GCE_AL', paperId: 'pp_ol_free' })).status).toBe(404);
    expect((await post({ path: 'GCE_OL', paperId: 'pp_nope_1' })).status).toBe(404);
  });

  it('checks the request', async () => {
    expect((await post({ path: 'GCE_OL', paperId: '../../etc/passwd' })).status).toBe(400);
    expect((await post({ paperId: 'pp_ol_free' })).status).toBe(400);
    expect((await post('not json')).status).toBe(400);
    expect((await post({ path: 'GCE_OL', paperId: 'pp_ol_free' }, null)).status).toBe(401);
  });

  it('says little when the file cannot be signed, and still serves when logging fails', async () => {
    signStatus = 400;
    const r = await post({ path: 'GCE_OL', paperId: 'pp_ol_free' });
    expect(r.status).toBe(503);
    expect(r.body.message).not.toMatch(/bucket|storage/i);
    signStatus = 200;
    logFails = true;
    expect((await post({ path: 'GCE_OL', paperId: 'pp_ol_free' })).status).toBe(200);
  });

  it('signs the enhanced copy when there is one, and refuses a path that climbs out', async () => {
    const r = await post({ path: 'GCE_OL', paperId: 'pp_ol_enhanced' });
    expect(r.status).toBe(200);
    expect(r.body.url).toBe('https://db.example.test/storage/v1/object/sign/boshplus-papers/enhanced/v1/GCE_Ordinary_Level/Mathematics/2099/GCE_OL_Mathematics_2099_BoshPlus.pdf?token=t0k');
    expect(r.body.paper.enhanced).toBe(true);
    calls = [];
    expect((await post({ path: 'GCE_OL', paperId: 'pp_ol_sneaky' })).status).toBe(503);
    expect(calls.some((c) => c.url.includes('/object/sign/'))).toBe(false);
  });

  it('is rate limited per student', async () => {
    const who = newUser();
    const statuses: number[] = [];
    for (let i = 0; i < 16; i++) statuses.push((await post({ path: 'GCE_OL', paperId: 'pp_ol_free' }, who)).status);
    expect(statuses.slice(0, 15).every((s) => s === 200)).toBe(true);
    expect(statuses[15]).toBe(429);
  });
});
