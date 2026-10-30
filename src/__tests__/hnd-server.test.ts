/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/hnd+api';
import { decodeCursor, encodeCursor, parseFilters, parsePdfRequest, pdfConfigFromEnv, shapePart, shapeQuestion } from '@/server/hnd';

// All papers and questions here are SYNTHETIC test data.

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

const SECRET = 'x'.repeat(40);
const ENV = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  SUPABASE_URL: 'https://db.example.test/',
  SUPABASE_SECRET_KEY: 'sb_secret_testkey',
  HND_PDF_SERVICE_URL: 'https://pdf.example.test',
  HND_SERVICE_SECRET: SECRET,
};
const KEYS = [...Object.keys(ENV), 'CLERK_JWT_KEY', 'HND_PDF_REQUIRES_PREMIUM'];
const saved: Record<string, string | undefined> = {};
const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
let calls: { url: string; body: any; headers: Record<string, string> }[];
let premium = true;
let service: (body: any) => Response;

const ROW = {
  id: 'hnd_2099_algo_01__q1', exam_id: 'hnd_2099_algo_01', position: 1, section_id: null, question_number: '1', label: '1.', question_text: 'Define $x^2$.',
  marks: 5, marks_text: '(5 marks)', question_type: 'structured', options: [], tables: [], diagrams: [{ asset_id: 'a1', kind: 'diagram', caption: null, source_page: 1 }],
  subquestions: [{ id: 'hnd_2099_algo_01__q1.a', label: 'a)', text: 'Part a', marks: 2, marks_text: null, question_type: 'short_answer', options: [], tables: [], diagrams: [], subquestions: [] }],
  source_page: 1,
};
const EXAM = { id: 'hnd_2099_algo_01', exam_year: 2099, specialty: 'SYNTHETIC SWE', specialty_codes: ['SWE'], subject: 'Synthetic Algorithms', question_count: 1, source_filename: 'S.pdf', source_pages: [1, 2], sections: [], general_instructions: ['Answer all'] };

beforeEach(() => {
  calls = [];
  premium = true;
  service = () => Response.json({ url: 'https://db.example.test/storage/v1/object/sign/hnd/generated/ab/x.pdf?token=t', expiresAt: '2099-01-01T00:00:00Z', pages: 3, filename: 'BoshPlus-x.pdf', cached: false });
  for (const k of KEYS) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete process.env.HND_PDF_REQUIRES_PREMIUM;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push({ url, body, headers: init?.headers as Record<string, string> });
    if (url.startsWith('https://pdf.example.test')) return service(body);
    const fn = url.split('/rpc/')[1];
    if (fn === 'entitlement_get') return Response.json(premium ? { active: true, plan: 'premium', source: 'manual', expiresAt: null } : { active: false });
    if (fn === 'hnd_facets') return Response.json({ specialties: [{ name: 'SYNTHETIC SWE', codes: ['SWE'], papers: 2 }], subjects: [], years: [2099], sessions: [] });
    if (fn === 'hnd_search_exams') return Response.json({ items: [{ id: EXAM.id, year: 2099, subject: 'Synthetic Algorithms', specialtyCodes: ['SWE'], questionCount: 1 }], next: { y: 2099, id: EXAM.id } });
    if (fn === 'hnd_search_questions') return Response.json({ items: [{ ...ROW, text: ROW.question_text, examId: ROW.exam_id, number: '1', exam: { id: EXAM.id, year: 2099 } }], next: null });
    if (fn === 'hnd_get_exam') return Response.json(body.p_id === EXAM.id ? { exam: EXAM, questions: [ROW], assets: [{ id: 'a1', path: 'assets/secret/path.png' }] } : null);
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
const newUser = () => `user_hnd${String(++n).padStart(5, '0')}`;
async function get(query: string, who: string | null = newUser()) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.4.4.4' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request(`http://localhost/api/hnd?${query}`, { headers }));
  return { status: r.status, body: (await r.json()) as any };
}
async function post(body: unknown, who: string | null = newUser()) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.4.4.5', 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await POST(new Request('http://localhost/api/hnd', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}
const rpcCalls = () => calls.filter((c) => c.url.includes('/rpc/')).map((c) => ({ fn: c.url.split('/rpc/')[1], args: c.body }));

describe('what a student may send', () => {
  it('keeps only known, well-formed filters', () => {
    const f = parseFilters(new URLSearchParams('specialty=%20Software%20%0A Eng&year=2023&yearFrom=2025&yearTo=2020&session=May&paperNumber=1&examId=BAD%20ID&q=osi&evil=1'));
    expect(f).toEqual({ specialty: 'Software Eng', year: 2023, yearFrom: 2020, yearTo: 2025, session: 'May', paperNumber: '1', q: 'osi' });
    expect(parseFilters(new URLSearchParams('year=99&yearFrom=abcd&subject='))).toEqual({});
    expect(parseFilters(new URLSearchParams(`subject=${'a'.repeat(200)}`)).subject).toHaveLength(80);
  });

  it('round-trips the page cursor and rejects forged ones', () => {
    const c = encodeCursor({ y: 2023, e: 'hnd_2023_x_01', p: 4 });
    expect(decodeCursor(c)).toEqual({ y: 2023, e: 'hnd_2023_x_01', p: 4 });
    expect(decodeCursor(encodeCursor({ y: 2023, id: "x'; drop table--" }))).toBeNull();
    expect(decodeCursor(encodeCursor({ y: 'now' }))).toBeNull();
    expect(decodeCursor(encodeCursor({ sql: 1 }))).toBeNull();
    expect(decodeCursor('***')).toBeNull();
    expect(encodeCursor(null)).toBeNull();
  });

  it('checks PDF requests', () => {
    expect(parsePdfRequest({ kind: 'original', examId: 'hnd_2023_x_01' })).toEqual({ kind: 'original', examId: 'hnd_2023_x_01' });
    expect(parsePdfRequest({ kind: 'original', examId: '../etc' })).toHaveProperty('error');
    expect(parsePdfRequest({ kind: 'selection', questionIds: ['hnd_a__q1', 'hnd_a__q2'], title: ' My\u0000 revision ' })).toEqual({ kind: 'selection', questionIds: ['hnd_a__q1', 'hnd_a__q2'], title: 'My revision' });
    expect(parsePdfRequest({ kind: 'selection', questionIds: [] })).toHaveProperty('error');
    expect(parsePdfRequest({ kind: 'selection', questionIds: ['hnd_a__q1', 'hnd_a__q1'] })).toHaveProperty('error');
    expect(parsePdfRequest({ kind: 'compilation', questionIds: Array.from({ length: 101 }, (_, i) => `hnd_a__q${i}`) })).toHaveProperty('error');
    expect(parsePdfRequest({ kind: 'official', examId: 'hnd_a_01' })).toHaveProperty('error');
  });

  it('only talks to the PDF service over https (or this machine) with a long secret', () => {
    expect(pdfConfigFromEnv({ HND_PDF_SERVICE_URL: 'http://pdf.example.com', HND_SERVICE_SECRET: SECRET })).toBeNull();
    expect(pdfConfigFromEnv({ HND_PDF_SERVICE_URL: 'https://pdf.example.com', HND_SERVICE_SECRET: 'short' })).toBeNull();
    expect(pdfConfigFromEnv({ HND_PDF_SERVICE_URL: 'http://localhost:8790/', HND_SERVICE_SECRET: SECRET })).toEqual({ url: 'http://localhost:8790', secret: SECRET, requiresPremium: true });
    expect(pdfConfigFromEnv({ HND_PDF_SERVICE_URL: 'https://p.example.com', HND_SERVICE_SECRET: SECRET, HND_PDF_REQUIRES_PREMIUM: 'FALSE' })?.requiresPremium).toBe(false);
  });

  it('shapes nested questions without storage paths', () => {
    const q = shapeQuestion(ROW);
    expect(q).toMatchObject({ id: ROW.id, number: '1', text: 'Define $x^2$.', marks: 5, figures: 1, examId: EXAM.id });
    expect(q.parts[0]).toMatchObject({ label: 'a)', text: 'Part a', marks: 2, parts: [] });
    expect(JSON.stringify(q)).not.toContain('asset');
    expect(shapePart(null)).toMatchObject({ id: '', text: '', parts: [] });
  });
});

describe('GET /api/hnd', () => {
  it('needs a login, and says 503 when not set up', async () => {
    expect((await get('view=facets', null)).status).toBe(401);
    delete process.env.SUPABASE_URL;
    expect((await get('view=facets')).status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('serves filters, pages of papers with an opaque cursor, and questions with their paper', async () => {
    expect((await get('view=facets')).body.years).toEqual([2099]);
    const papers = await get('view=papers&specialty=SWE&limit=500');
    expect(papers.status).toBe(200);
    expect(papers.body.items[0]).toMatchObject({ id: EXAM.id, year: 2099, questionCount: 1 });
    expect(decodeCursor(papers.body.next)).toEqual({ y: 2099, id: EXAM.id });
    const next = await get(`view=papers&specialty=SWE&cursor=${papers.body.next}`);
    expect(next.status).toBe(200);
    const sent = rpcCalls().filter((c) => c.fn === 'hnd_search_exams');
    expect(sent[0].args).toEqual({ p_filters: { specialty: 'SWE' }, p_limit: 50, p_cursor: null });
    expect(sent[1].args.p_cursor).toEqual({ y: 2099, id: EXAM.id });
    const qs = await get('view=questions&q=define');
    expect(qs.body.items[0]).toMatchObject({ id: ROW.id, paper: { id: EXAM.id, year: 2099 } });
  });

  it('serves one whole paper, and 404 / 400 for unknown or bad ids', async () => {
    const r = await get(`view=paper&id=${EXAM.id}`);
    expect(r.status).toBe(200);
    expect(r.body.paper).toMatchObject({ id: EXAM.id, year: 2099, instructions: ['Answer all'], source: { filename: 'S.pdf', pages: [1, 2] } });
    expect(r.body.questions).toHaveLength(1);
    expect(JSON.stringify(r.body)).not.toContain('secret/path');
    expect((await get('view=paper&id=hnd_none_01')).status).toBe(404);
    expect((await get('view=paper&id=..%2F..')).status).toBe(400);
    expect((await get('view=everything')).status).toBe(400);
  });

  it('says plainly when the bank is not set up or not reachable (never "could not save")', async () => {
    mockFetch.mockImplementation(async (url) => (url.includes('/rpc/') ? Response.json({ code: 'PGRST202' }, { status: 404 }) : new Response('', { status: 500 })));
    const missing = await get('view=facets');
    expect(missing).toEqual({ status: 503, body: { error: 'not_configured', message: 'HND past papers are not available yet. Please check back soon.' } });
    mockFetch.mockImplementation(async () => {
      throw new Error('down');
    });
    const down = await get('view=papers');
    expect(down.status).toBe(503);
    expect(down.body.message).toBe('HND past papers could not be loaded. Please try again.');
  });
});

describe('POST /api/hnd (PDFs)', () => {
  it('checks Premium on the server, then asks the PDF service with the secret and the student id', async () => {
    const who = newUser();
    const r = await post({ kind: 'original', examId: EXAM.id }, who);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ url: expect.stringContaining('/storage/v1/object/sign/'), expiresAt: '2099-01-01T00:00:00Z', pages: 3, filename: 'BoshPlus-x.pdf', cached: false });
    expect(rpcCalls()).toEqual([{ fn: 'entitlement_get', args: { p_user: who } }]);
    const svc = calls.find((c) => c.url === 'https://pdf.example.test/v1/render')!;
    expect(svc.headers['x-hnd-service-key']).toBe(SECRET);
    expect(svc.body).toEqual({ userId: who, request: { kind: 'original', examId: EXAM.id } });
  });

  it('refuses students without Premium (402) and never calls the PDF service', async () => {
    premium = false;
    const r = await post({ kind: 'selection', questionIds: [ROW.id] });
    expect(r.status).toBe(402);
    expect(r.body.error).toBe('premium_required');
    expect(calls.some((c) => c.url.startsWith('https://pdf.'))).toBe(false);
  });

  it('lets everyone download when HND_PDF_REQUIRES_PREMIUM=false', async () => {
    premium = false;
    process.env.HND_PDF_REQUIRES_PREMIUM = 'false';
    expect((await post({ kind: 'selection', questionIds: [ROW.id] })).status).toBe(200);
    expect(rpcCalls()).toEqual([]);
  });

  it('passes on "not available" with the missing ids, but hides service failures', async () => {
    service = () => Response.json({ error: 'not_found', message: '1 of the chosen questions are not available any more.', details: { missing: ['hnd_a__q9'] } }, { status: 404 });
    const missing = await post({ kind: 'selection', questionIds: ['hnd_a__q9'] });
    expect(missing).toEqual({ status: 404, body: { error: 'not_found', message: expect.any(String), details: { missing: ['hnd_a__q9'] } } });
    service = () => Response.json({ error: 'unauthorized', message: 'Not allowed.' }, { status: 401 });
    const broken = await post({ kind: 'original', examId: EXAM.id });
    expect(broken.status).toBe(503);
    expect(JSON.stringify(broken.body)).not.toContain('allowed');
    service = () => Response.json({ url: 'javascript:alert(1)' });
    expect((await post({ kind: 'original', examId: EXAM.id })).status).toBe(503);
  });

  it('rejects bad bodies before anything else, and 503 when the PDF service is not configured', async () => {
    expect((await post('not json')).status).toBe(400);
    expect((await post({ kind: 'selection', questionIds: ['BAD ID'] })).status).toBe(400);
    expect(calls).toHaveLength(0);
    delete process.env.HND_SERVICE_SECRET;
    expect((await post({ kind: 'original', examId: EXAM.id })).status).toBe(503);
  });
});
