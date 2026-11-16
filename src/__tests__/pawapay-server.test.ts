/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { POST as CALLBACK } from '@/app/api/pawapay-callback+api';
import { GET, POST } from '@/app/api/pay+api';
import { cameroonMsisdn, premiumOffer, settlePayment, wholeAmount, type PaymentRow } from '@/server/pawapay';

describe('the small helpers', () => {
  it('reads Cameroon mobile numbers the way people type them', () => {
    for (const v of ['677123456', '6 77 12 34 56', '+237 677 12 34 56', '00237677123456', '237-677-123-456']) expect(cameroonMsisdn(v)).toBe('237677123456');
    for (const v of ['77123456', '577123456', '+33 6 12 34 56 78', '2376771234567', '', 42, null]) expect(cameroonMsisdn(v)).toBeNull();
  });

  it('only accepts whole francs from pawaPay', () => {
    expect(wholeAmount('2000')).toBe(2000);
    expect(wholeAmount('2000.00')).toBe(2000);
    expect(wholeAmount('2000.50')).toBeNull();
    expect(wholeAmount('abc')).toBeNull();
  });

  it('puts Premium on sale only with a whole, positive price', () => {
    expect(premiumOffer({})).toBeNull();
    expect(premiumOffer({ PREMIUM_PRICE_XAF: '0' })).toBeNull();
    expect(premiumOffer({ PREMIUM_PRICE_XAF: '1500.5' })).toBeNull();
    expect(premiumOffer({ PREMIUM_PRICE_XAF: '1500' })).toEqual({ amount: 1500, currency: 'XAF', days: 30 });
    expect(premiumOffer({ PREMIUM_PRICE_XAF: '1500', PREMIUM_DAYS: '90' })).toEqual({ amount: 1500, currency: 'XAF', days: 90 });
  });
});

/* ------------------------------------------------------------------ the routes, with pawaPay and the database faked */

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

const ENV = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  SUPABASE_URL: 'https://db.example.test',
  SUPABASE_SECRET_KEY: 'sb_secret_testkey',
  PAWAPAY_API_TOKEN: 'pawapay_test_token',
  PREMIUM_PRICE_XAF: '2000',
  PREMIUM_DAYS: '30',
};
const KEYS = [...Object.keys(ENV), 'CLERK_JWT_KEY', 'PAWAPAY_ENV'];
const saved: Record<string, string | undefined> = {};

/** A tiny fake of our payments table and of pawaPay. */
let rows: Map<string, PaymentRow>;
let pawa: { start: unknown; state: Record<string, unknown> };
let calls: string[];
let grants: { user: string; amount: number }[];

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete process.env.PAWAPAY_ENV;
  rows = new Map();
  pawa = { start: { status: 'ACCEPTED' }, state: {} };
  calls = [];
  grants = [];
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.startsWith('https://api.sandbox.pawapay.io')) {
      calls.push(`${init?.method ?? 'GET'} ${url.replace('https://api.sandbox.pawapay.io', '')}`);
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer pawapay_test_token');
      if (init?.method === 'POST') return Response.json({ depositId: body.depositId, ...(pawa.start as object) });
      const id = url.split('/').pop()!;
      return Response.json(pawa.state[id] ?? { status: 'NOT_FOUND' });
    }
    const fn = url.split('/rpc/')[1];
    calls.push(`db ${fn}`);
    switch (fn) {
      case 'pay_create':
        rows.set(body.p_deposit_id, {
          depositId: body.p_deposit_id, purpose: body.p_purpose, userId: body.p_user, days: body.p_days, amount: body.p_amount,
          currency: body.p_currency, status: 'initiated', failure: null, createdAt: new Date().toISOString(),
        });
        return Response.json({ ok: true });
      case 'pay_get':
        return Response.json(rows.get(body.p_deposit_id) ?? null);
      case 'pay_mark': {
        const r = rows.get(body.p_deposit_id)!;
        if (r.status !== 'completed') Object.assign(r, { status: body.p_status, failure: body.p_failure ?? null });
        return Response.json(true);
      }
      case 'pay_complete': {
        const r = rows.get(body.p_deposit_id)!;
        if (r.status === 'completed') return Response.json({ ok: true, already: true });
        if (body.p_amount !== r.amount || body.p_currency.toUpperCase() !== r.currency) return Response.json({ error: 'mismatch' });
        r.status = 'completed';
        grants.push({ user: r.userId!, amount: body.p_amount });
        return Response.json({ ok: true, already: false });
      }
      case 'entitlement_get':
        return Response.json({ active: true, source: 'payment', expiresAt: '2027-01-01T00:00:00Z' });
      default:
        throw new Error(`unexpected rpc ${fn}`);
    }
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
const newUser = () => `user_pay${String(++n).padStart(5, '0')}`;
async function headers(who: string | null) {
  const h: Record<string, string> = { 'x-forwarded-for': `10.9.${n}.1`, 'content-type': 'application/json' };
  if (who) h.authorization = `Bearer ${await tokenFor(who)}`;
  return h;
}
async function offer(who: string | null) {
  const r = await GET(new Request('http://localhost/api/pay', { headers: await headers(who) }));
  return { status: r.status, body: (await r.json()) as any };
}
async function start(who: string | null, body: unknown) {
  const r = await POST(new Request('http://localhost/api/pay', { method: 'POST', headers: await headers(who), body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}
async function check(who: string | null, id: string) {
  const r = await GET(new Request(`http://localhost/api/pay?id=${id}`, { headers: await headers(who) }));
  return { status: r.status, body: (await r.json()) as any };
}
const completed = (id: string, amount = '2000.00', currency = 'XAF') => ({ status: 'FOUND', data: { depositId: id, status: 'COMPLETED', amount, currency } });

describe('GET /api/pay (the offer)', () => {
  it('gives the server\'s price to a signed-in student', async () => {
    expect(await offer(newUser())).toEqual({ status: 200, body: { available: true, amount: 2000, currency: 'XAF', days: 30 } });
  });
  it('says "not available" while there is no price or no pawaPay token, and 401 without a login', async () => {
    delete process.env.PREMIUM_PRICE_XAF;
    expect((await offer(newUser())).body).toEqual({ available: false });
    process.env.PREMIUM_PRICE_XAF = '2000';
    delete process.env.PAWAPAY_API_TOKEN;
    expect((await offer(newUser())).body).toEqual({ available: false });
    expect((await offer(null)).status).toBe(401);
  });
});

describe('paying for Premium', () => {
  it('saves the payment first, asks pawaPay for the server\'s amount, and gives Premium only once pawaPay says COMPLETED', async () => {
    const who = newUser();
    const s = await start(who, { phone: '6 77 12 34 56', provider: 'mtn', amount: 1 });
    expect(s.status).toBe(200);
    expect(s.body.status).toBe('pending');
    const id: string = s.body.depositId;
    expect(calls.slice(0, 3)).toEqual(['db pay_create', 'POST /v2/deposits', 'db pay_mark']);
    const sent = JSON.parse(String(mockFetch.mock.calls.find(([u]) => u.endsWith('/v2/deposits'))![1]!.body));
    // The amount the app tried to send is ignored: the server's price is used.
    expect(sent).toMatchObject({ depositId: id, amount: '2000', currency: 'XAF', payer: { type: 'MMO', accountDetails: { phoneNumber: '237677123456', provider: 'MTN_MOMO_CMR' } } });
    expect(sent.customerMessage).toMatch(/^[A-Za-z0-9 ]{4,22}$/);

    // Still processing: nothing given.
    pawa.state[id] = { status: 'FOUND', data: { depositId: id, status: 'PROCESSING' } };
    expect((await check(who, id)).body).toEqual({ status: 'pending' });
    expect(grants).toEqual([]);

    pawa.state[id] = completed(id);
    const done = await check(who, id);
    expect(done.body.status).toBe('completed');
    expect(done.body.premium).toEqual({ premium: true, source: 'payment', expiresAt: '2027-01-01T00:00:00.000Z' });
    expect(grants).toEqual([{ user: who, amount: 2000 }]);

    // The callback arriving afterwards changes nothing.
    await CALLBACK(new Request('http://localhost/api/pawapay-callback', { method: 'POST', body: JSON.stringify({ depositId: id, status: 'COMPLETED' }) }));
    expect(grants).toHaveLength(1);
  });

  it('records a failure with pawaPay\'s reason and gives nothing', async () => {
    const who = newUser();
    const id = (await start(who, { phone: '699000000', provider: 'orange' })).body.depositId;
    pawa.state[id] = { status: 'FOUND', data: { depositId: id, status: 'FAILED', failureReason: { failureCode: 'INSUFFICIENT_BALANCE' } } };
    expect((await check(who, id)).body).toEqual({ status: 'failed', reason: 'INSUFFICIENT_BALANCE' });
    expect(rows.get(id)!.status).toBe('failed');
    expect(grants).toEqual([]);
  });

  it('refuses a COMPLETED deposit for another amount', async () => {
    const who = newUser();
    const id = (await start(who, { phone: '677123456', provider: 'mtn' })).body.depositId;
    pawa.state[id] = completed(id, '100');
    expect((await check(who, id)).body).toEqual({ status: 'failed', reason: 'mismatch' });
    expect(grants).toEqual([]);
  });

  it('turns away a bad number or network before anything is saved', async () => {
    const who = newUser();
    expect((await start(who, { phone: '12345', provider: 'mtn' })).body.error).toBe('bad_phone');
    expect((await start(who, { phone: '677123456', provider: 'moov' })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('reports pawaPay rejecting the request, and keeps the payment open when pawaPay\'s answer is unclear', async () => {
    const who = newUser();
    pawa.start = { status: 'REJECTED', failureReason: { failureCode: 'INVALID_PHONE_NUMBER' } };
    const r = await start(who, { phone: '677123456', provider: 'mtn' });
    expect(r).toMatchObject({ status: 400, body: { error: 'rejected', reason: 'INVALID_PHONE_NUMBER' } });

    mockFetch.mockImplementationOnce(async () => Response.json({ ok: true })); // pay_create
    mockFetch.mockImplementationOnce(async () => {
      throw new Error('timeout');
    }); // pawaPay times out
    const unclear = await start(who, { phone: '677123456', provider: 'mtn' });
    expect(unclear.body.status).toBe('pending');
  });

  it('never shows one student\'s payment to another', async () => {
    const id = (await start(newUser(), { phone: '677123456', provider: 'mtn' })).body.depositId;
    pawa.state[id] = completed(id);
    expect((await check(newUser(), id)).status).toBe(404);
    expect(grants).toEqual([]);
  });

  it('needs a login to start a payment', async () => {
    expect((await start(null, { phone: '677123456', provider: 'mtn' })).status).toBe(401);
  });
});

describe('the pawaPay callback', () => {
  it('asks pawaPay itself instead of trusting the body', async () => {
    const who = newUser();
    const id = (await start(who, { phone: '677123456', provider: 'mtn' })).body.depositId;
    // A forged "COMPLETED" while pawaPay says it is still processing: nothing is given.
    pawa.state[id] = { status: 'FOUND', data: { depositId: id, status: 'PROCESSING' } };
    const r = await CALLBACK(new Request('http://localhost/api/pawapay-callback', { method: 'POST', body: JSON.stringify({ depositId: id, status: 'COMPLETED', amount: '2000' }) }));
    expect(r.status).toBe(200);
    expect(grants).toEqual([]);
    expect(calls).toContain(`GET /v2/deposits/${id}`);

    pawa.state[id] = completed(id);
    await CALLBACK(new Request('http://localhost/api/pawapay-callback', { method: 'POST', body: JSON.stringify({ depositId: id }) }));
    expect(grants).toEqual([{ user: who, amount: 2000 }]);
  });

  it('says 200 to deposits that are not ours, so pawaPay stops retrying', async () => {
    const r = await CALLBACK(new Request('http://localhost/api/pawapay-callback', { method: 'POST', body: JSON.stringify({ depositId: 'not-a-uuid' }) }));
    expect(r.status).toBe(200);
  });
});

describe('settlePayment', () => {
  it('gives a deposit pawaPay has never heard of 15 minutes before calling it failed', async () => {
    const row: PaymentRow = { depositId: '11111111-1111-4111-8111-111111111111', purpose: 'premium', userId: 'user_x', days: 30, amount: 2000, currency: 'XAF', status: 'accepted', failure: null, createdAt: new Date().toISOString() };
    rows.set(row.depositId, row);
    const config = { base: 'https://api.sandbox.pawapay.io', token: 'pawapay_test_token' };
    expect(await settlePayment(row, config)).toEqual({ status: 'pending' });
    expect(await settlePayment(row, config, undefined, Date.now() + 16 * 60_000)).toEqual({ status: 'failed', reason: 'NOT_FOUND' });
  });
});
