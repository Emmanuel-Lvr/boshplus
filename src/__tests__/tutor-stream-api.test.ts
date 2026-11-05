/** @jest-environment node */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { POST } from '@/app/api/tutor+api';
import { hasSyllabus, systemPromptFor } from '@/server/tutor-prompt';

const mockStream = jest.fn<(provider: string, system: string, turns: unknown[], onText: (p: string) => void, options?: { signal?: AbortSignal }) => Promise<string>>();
const mockReply = jest.fn<(provider: string, system: string, turns: { role: string; content: string }[], options?: unknown) => Promise<string>>();
jest.mock('@/server/tutor-providers', () => {
  const actual = jest.requireActual<typeof import('@/server/tutor-providers')>('@/server/tutor-providers');
  return { ...actual, hasKey: () => true, pickProvider: () => 'gemini', streamReply: (...a: Parameters<typeof mockStream>) => mockStream(...a), generateReply: (...a: Parameters<typeof mockReply>) => mockReply(...a) };
});
jest.mock('@/server/guard', () => ({ guard: async () => null }));

const profile = { path: 'GCE_AL', subjects: ['al-math'] };
const post = (body: unknown, signal?: AbortSignal) => POST(new Request('http://localhost/api/tutor', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal }));
const events = async (res: Response) => (await res.text()).trim().split('\n').map((l) => JSON.parse(l));

beforeEach(() => {
  mockStream.mockReset();
  mockReply.mockReset();
});

describe('POST /api/tutor with stream: true', () => {
  it('sends what is happening, then the answer in pieces, then the whole answer with its follow-ups taken off', async () => {
    mockStream.mockImplementation(async (_p, _s, _t, onText) => {
      const pieces = ['The derivative of $x^3$ ', 'is $3x^2$, by the **power rule**.', '\n<followups>\nWhy times 3?\nTry $x^4$ with me\nWhat about $5x^3$?\n</followups>'];
      for (const p of pieces) onText(p);
      return pieces.join('');
    });
    const res = await post({ profile, messages: [{ role: 'user', content: 'Differentiate x^3' }], stream: true, math: 'latex' });
    expect(res.headers.get('content-type')).toContain('ndjson');
    const ev = await events(res);
    expect(ev.slice(0, 3)).toEqual([{ type: 'status', status: 'reading' }, { type: 'status', status: 'syllabus' }, { type: 'status', status: 'writing' }]);
    const shown = ev.filter((e) => e.type === 'text').map((e) => e.text).join('');
    expect(shown).not.toContain('followups');
    expect(shown).not.toContain('Why times 3');
    expect(ev.at(-1)).toEqual({ type: 'done', reply: 'The derivative of $x^3$ is $3x^2$, by the **power rule**.', followUps: ['Why times 3?', 'Try $x^4$ with me', 'What about $5x^3$?'] });
    // Maths as LaTeX only for an app that asked for it.
    expect(mockStream.mock.calls[0][1]).toContain('LaTeX');
    expect(mockStream.mock.calls[0][1]).not.toContain('NEVER use LaTeX');
  });

  it('reports a failure part-way without taking back what was sent', async () => {
    const { TutorServerError } = jest.requireActual<typeof import('@/server/tutor-providers')>('@/server/tutor-providers');
    mockStream.mockImplementation(async (_p, _s, _t, onText) => {
      onText('A long enough first part of the answer that gets sent, ');
      throw new TutorServerError('unavailable', 'Ollie could not reach his books. Please try again.', 502);
    });
    const ev = await events(await post({ profile, messages: [{ role: 'user', content: 'Explain' }], stream: true }));
    expect(ev.some((e) => e.type === 'text')).toBe(true);
    expect(ev.at(-1)).toEqual({ type: 'error', error: 'unavailable', message: 'Ollie could not reach his books. Please try again.' });
  });

  it('passes the request’s signal on, so Stop reaches the model', async () => {
    let seen: AbortSignal | undefined;
    mockStream.mockImplementation(async (_p, _s, _t, _onText, options) => {
      seen = options?.signal;
      return 'ok answer that is long enough';
    });
    await events(await post({ profile, messages: [{ role: 'user', content: 'Hi' }], stream: true }));
    expect(seen).toBeInstanceOf(AbortSignal);
  });

  it('still answers in one piece for app versions that do not stream, with plain maths', async () => {
    mockReply.mockResolvedValue('x² is x times x.');
    const res = await post({ profile, messages: [{ role: 'user', content: 'What is x²?' }] });
    expect(await res.json()).toEqual({ reply: 'x² is x times x.', followUps: [] });
    expect(mockReply.mock.calls[0][1]).toContain('NEVER use LaTeX');
  });
});

describe('POST /api/tutor with cardFrom', () => {
  it('makes one revision card from an answer, using only its words', async () => {
    mockReply.mockResolvedValue('{"kind":"formula","front":"Derivative of x^3","back":"It is $3x^2$, by the power rule.","topic":"Power rule"}');
    const res = await post({ profile, cardFrom: { question: 'Differentiate x^3', answer: 'It is $3x^2$, by the power rule.' } });
    expect(await res.json()).toEqual({ card: { kind: 'formula', front: 'Derivative of x^3', back: 'It is $3x^2$, by the power rule.', topic: 'Power rule' } });
    expect(mockReply.mock.calls[0][1]).toContain('never add facts');
  });

  it('refuses an empty answer and an unusable card', async () => {
    expect((await post({ profile, cardFrom: { question: 'x', answer: '  ' } })).status).toBe(400);
    mockReply.mockResolvedValue('{"kind":"poem","front":""}');
    expect((await post({ profile, cardFrom: { question: 'x', answer: 'An answer' } })).status).toBe(502);
  });
});

describe('the instructions', () => {
  it('sets the level only when asked, and knows when the syllabus is really in them', () => {
    expect(systemPromptFor(profile as never, { level: 'simpler' })).toContain('simpler explanations');
    expect(systemPromptFor(profile as never, { level: 'challenge' })).toContain('challenged');
    expect(systemPromptFor(profile as never)).not.toContain('LEVEL.');
    expect(typeof hasSyllabus(profile as never)).toBe('boolean');
  });
});
