import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { STREAM_STALL_MS, streamTutor, TutorStreamError } from '@/lib/tutor';
import { activeChatOf, threadOf, useTutorStore } from '@/store/tutor';
import { ago, continueChat, daysToExam, greeting, mission, subjectCards } from '@/tutor/home';

const mockFetch = jest.fn<(url: string, init: { body: string; signal?: AbortSignal }) => Promise<unknown>>();
jest.mock('expo/fetch', () => ({ fetch: (url: string, init: { body: string; signal?: AbortSignal }) => mockFetch(url, init) }));
jest.mock('@/lib/api', () => ({ serverUrl: (p: string) => `https://server.test${p}`, apiHeaders: async () => ({ 'content-type': 'application/json' }), postJson: jest.fn() }));

const enc = new TextEncoder();
/** A response whose body arrives in the given chunks (each a string), like the server's stream. */
function streamed(chunks: string[], { fail }: { fail?: boolean } = {}) {
  let i = 0;
  return {
    ok: true,
    body: {
      getReader: () => ({
        read: async () => {
          if (i < chunks.length) return { value: enc.encode(chunks[i++]), done: false };
          if (fail) throw new Error('connection reset');
          return { value: undefined, done: true };
        },
      }),
    },
  };
}
const line = (o: unknown) => `${JSON.stringify(o)}\n`;
const profile = { path: 'GCE_AL' as const, subjects: ['al-math'] };
const thread = [{ id: '1', role: 'user' as const, text: 'Differentiate x^3', at: 1 }];

describe('streamTutor', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('reports what Ollie is doing and the answer as it grows, split across chunks anywhere', async () => {
    const all = line({ type: 'status', status: 'reading' }) + line({ type: 'status', status: 'writing' }) + line({ type: 'text', text: 'It is ' }) + line({ type: 'text', text: '$3x^2$.' }) + line({ type: 'done', reply: 'It is $3x^2$.', followUps: ['Why?', 3, 'And $x^4$?'] });
    mockFetch.mockResolvedValue(streamed([all.slice(0, 17), all.slice(17, 90), all.slice(90)]));
    const statuses: string[] = [];
    const texts: string[] = [];
    const answer = await streamTutor(profile, thread, 'en', { mode: 'direct', level: 'simpler', focus: 'al-math', onStatus: (s) => statuses.push(s), onText: (t) => texts.push(t) });
    expect(answer).toEqual({ reply: 'It is $3x^2$.', followUps: ['Why?', 'And $x^4$?'], stopped: false, blocks: [] });
    expect(statuses).toEqual(['reading', 'writing']);
    expect(texts).toEqual(['It is ', 'It is $3x^2$.']);
    const sent = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(mockFetch.mock.calls[0][0]).toBe('https://server.test/api/tutor');
    expect(sent).toMatchObject({ stream: true, math: 'latex', mode: 'direct', level: 'simpler', focus: 'al-math' });
  });

  it('keeps what had arrived when the student stops', async () => {
    const controller = new AbortController();
    mockFetch.mockImplementation(async () => {
      const r = streamed([line({ type: 'text', text: 'Half an answer' })]);
      return { ...r, body: { getReader: () => {
        const inner = r.body.getReader();
        return { read: async () => {
          const x = await inner.read();
          if (!x.done) return x;
          controller.abort();
          throw new Error('aborted');
        } };
      } } };
    });
    const answer = await streamTutor(profile, thread, 'en', { signal: controller.signal });
    expect(answer).toMatchObject({ reply: 'Half an answer', followUps: [], stopped: true, blocks: [] });
  });

  it('carries the text so far when the connection drops or the server reports a failure', async () => {
    mockFetch.mockResolvedValue(streamed([line({ type: 'text', text: 'Part one. ' })], { fail: true }));
    await expect(streamTutor(profile, thread)).rejects.toMatchObject({ code: 'offline', partial: 'Part one. ' });
    mockFetch.mockResolvedValue(streamed([line({ type: 'text', text: 'Part. ' }), line({ type: 'error', error: 'unavailable', message: 'Busy.' })]));
    const error = await streamTutor(profile, thread).catch((e) => e);
    expect(error).toBeInstanceOf(TutorStreamError);
    expect(error).toMatchObject({ code: 'unavailable', message: 'Busy.', partial: 'Part. ' });
  });

  it('says it cannot reach the server when the request itself fails, and skips garbled lines', async () => {
    mockFetch.mockRejectedValue(new Error('network'));
    await expect(streamTutor(profile, thread)).rejects.toMatchObject({ code: 'offline' });
    mockFetch.mockResolvedValue(streamed(['not json\n', line({ type: 'done', reply: 'Fine.', followUps: [] })]));
    expect((await streamTutor(profile, thread)).reply).toBe('Fine.');
  });

  it('gives up on a connection that goes quiet, keeps what arrived, and closes the request', async () => {
    jest.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      let release: ((r: { value: undefined; done: true }) => void) | undefined;
      let reads = 0;
      mockFetch.mockImplementation(async (_url, init) => {
        signal = init.signal;
        return {
          ok: true,
          body: {
            getReader: () => ({
              // The first piece arrives; then nothing ever does, as when a phone loses its signal without noticing.
              read: () => (reads++ === 0 ? Promise.resolve({ value: enc.encode(line({ type: 'text', text: 'So far. ' })), done: false }) : new Promise((resolve) => (release = resolve))),
              cancel: async () => release?.({ value: undefined, done: true }),
            }),
          },
        };
      });
      const pending = streamTutor(profile, thread).catch((e) => e);
      await jest.advanceTimersByTimeAsync(STREAM_STALL_MS - 1000);
      expect(signal?.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(2000);
      const error = await pending;
      expect(error).toBeInstanceOf(TutorStreamError);
      expect(error).toMatchObject({ code: 'offline', partial: 'So far. ' });
      expect(signal?.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('asks for lesson blocks only when told to, and hands over each checked block and the outline', async () => {
    const quiz = { id: 'b1', kind: 'quiz', question: 'Which is a vector?', options: ['Mass', 'Velocity'], answer: 1, why: 'It has a direction.' };
    const all =
      line({ type: 'plan', items: [{ kind: 'text', label: 'The idea' }, { kind: 'quiz', label: 'Check yourself' }, { kind: 'nonsense', label: 'x' }] }) +
      line({ type: 'text', text: 'Velocity has a direction.\n\n[[ollie:b1]]\n\n' }) +
      line({ type: 'block', block: quiz }) +
      line({ type: 'block', block: { id: 'b2', kind: 'quiz', question: 'Bad', options: ['A'], answer: 5 } }) +
      line({ type: 'done', reply: 'Velocity has a direction.\n\n[[ollie:b1]]', followUps: [], blocks: [quiz, { id: 'b9', kind: 'html', source: '<script>' }] });
    mockFetch.mockResolvedValue(streamed([all]));
    const plans: unknown[] = [];
    const seen: number[] = [];
    const answer = await streamTutor(profile, thread, 'en', { blocks: true, onPlan: (p) => plans.push(p), onBlocks: (b) => seen.push(b.length) });
    expect(JSON.parse(mockFetch.mock.calls[0][1].body).blocks).toBe(true);
    expect(plans).toEqual([[{ kind: 'text', label: 'The idea' }, { kind: 'quiz', label: 'Check yourself' }]]);
    expect(seen).toEqual([1]);
    expect(answer.blocks).toEqual([quiz]);
    expect(answer.plan).toHaveLength(2);

    mockFetch.mockResolvedValue(streamed([line({ type: 'done', reply: 'Hi there, a plain answer.', followUps: [] })]));
    await streamTutor(profile, thread, 'en', {});
    expect(JSON.parse(mockFetch.mock.calls[1][1].body).blocks).toBeUndefined();
  });

  it('sends earlier answers with their blocks written out in words', async () => {
    mockFetch.mockResolvedValue(streamed([line({ type: 'done', reply: 'Fine answer here.', followUps: [] })]));
    const history = [
      { id: '1', role: 'user' as const, text: 'Teach me vectors', at: 1 },
      { id: '2', role: 'assistant' as const, text: 'Look:\n\n[[ollie:b1]]', at: 2, blocks: [{ id: 'b1', kind: 'callout' as const, tone: 'tip' as const, text: 'Arrows show direction.' }] },
      { id: '3', role: 'user' as const, text: 'More', at: 3 },
    ];
    await streamTutor(profile, history, 'en', {});
    const sent = JSON.parse(mockFetch.mock.calls[0][1].body).messages;
    expect(sent[1].content).toContain('Arrows show direction.');
    expect(sent[1].content).not.toContain('[[ollie:');
  });

  it("treats the student's Stop as stopped, not as a dropped connection", async () => {
    const controller = new AbortController();
    mockFetch.mockImplementation(async (_url, init) => {
      init.signal?.addEventListener('abort', () => undefined);
      controller.abort();
      throw new Error('aborted');
    });
    await expect(streamTutor(profile, thread, 'en', { signal: controller.signal })).resolves.toMatchObject({ stopped: true, reply: '' });
  });
});

describe("Ollie's home", () => {
  const topic = (title: string, best: number, total: number, at = 1, subjectId = 'al-math') => ({ title, subjectId, subjectName: 'Mathematics', best, total, last: best, attempts: 1, at });

  it('greets by first name and time of day', () => {
    expect(greeting(8, 'Emmanuel Ndi')).toBe('Good morning, Emmanuel');
    expect(greeting(14, 'Student')).toBe('Good afternoon');
    expect(greeting(20, '')).toBe('Good evening');
  });

  it('counts days to the exam only from a real date that has not passed', () => {
    const now = new Date(2026, 10, 5);
    expect(daysToExam('2026-11-15', now)).toBe(10);
    expect(daysToExam('2026-11-05', now)).toBe(0);
    expect(daysToExam('2026-01-01', now)).toBeNull();
    expect(daysToExam(undefined, now)).toBeNull();
  });

  it("picks the weakest topic, then the subject with most mistakes, then a first step, and says why in the student's numbers", () => {
    const weak = mission(profile, [topic('Integration', 2, 5, 9), topic('Limits', 4, 5), topic('Vectors', 1, 5, 1, 'al-physics')], []);
    expect(weak).toMatchObject({ title: 'Integration', source: 'topic', subjectId: 'al-math' });
    expect(weak!.reason).toContain('2 out of 5');
    const mistakes = [{ key: 'a', paperId: 'p', questionId: 'q', lastPicked: 0, wrongCount: 1, addedAt: 1, subjectId: 'al-math', label: 'Mixed practice' }];
    expect(mission(profile, [topic('Limits', 5, 5)], mistakes as never)).toMatchObject({ source: 'mistakes', subjectId: 'al-math' });
    expect(mission(profile, [], [])).toMatchObject({ source: 'start', subjectId: 'al-math' });
    expect(mission({ path: 'GCE_AL', subjects: [] }, [], [])).toBeNull();
  });

  it('offers to continue only a recent chat with an answer, and builds subject cards from real practice', () => {
    const now = Date.UTC(2026, 10, 5, 12);
    const chat = (id: string, updatedAt: number, answered = true) => ({ id, title: id, createdAt: 0, updatedAt, messages: answered ? [{ id: 'm', role: 'assistant' as const, text: 'A', at: 0 }] : [] });
    expect(continueChat([chat('empty', now, false), chat('recent', now - 86_400_000)], now)?.id).toBe('recent');
    expect(continueChat([chat('old', now - 9 * 86_400_000)], now)).toBeNull();
    expect(ago(now - 86_400_000, now)).toBe('yesterday');
    const cards = subjectCards(profile, [topic('Integration', 2, 4, 5), topic('Limits', 4, 4, 9)]);
    expect(cards[0]).toMatchObject({ id: 'al-math', lastTopic: 'Limits', progress: 0.75 });
  });
});

describe('chat settings', () => {
  beforeEach(() => {
    useTutorStore.setState({ chats: {}, activeChat: {}, nextOptions: {} });
  });

  it('keeps the subject and style chosen before the first question for the chat it starts, then forgets them', () => {
    const s = useTutorStore.getState();
    s.setOptions('GCE_AL', { subject: 'al-math', mode: 'direct' });
    s.add('GCE_AL', { role: 'user', text: 'Hi' });
    expect(activeChatOf(useTutorStore.getState(), 'GCE_AL')).toMatchObject({ subject: 'al-math', mode: 'direct' });
    expect(useTutorStore.getState().nextOptions.GCE_AL).toBeUndefined();
    useTutorStore.getState().setOptions('GCE_AL', { level: 'challenge' });
    expect(activeChatOf(useTutorStore.getState(), 'GCE_AL')).toMatchObject({ subject: 'al-math', mode: 'direct', level: 'challenge' });
  });

  it('takes back only a reply, to ask again, and records why an answer was not helpful', () => {
    const s = useTutorStore.getState();
    s.add('GCE_AL', { role: 'user', text: 'Q' });
    expect(useTutorStore.getState().dropLastReply('GCE_AL')).toBe(false);
    const a = useTutorStore.getState().add('GCE_AL', { role: 'assistant', text: 'A' });
    useTutorStore.getState().rate('GCE_AL', a.id, 'down', 'Too complicated');
    expect(threadOf(useTutorStore.getState(), 'GCE_AL').at(-1)).toMatchObject({ rating: 'down', reason: 'Too complicated' });
    expect(useTutorStore.getState().dropLastReply('GCE_AL')).toBe(true);
    expect(threadOf(useTutorStore.getState(), 'GCE_AL').map((m) => m.text)).toEqual(['Q']);
  });
});

describe("Ollie's starters", () => {
  const { tutorChipsFor } = jest.requireActual<typeof import('@/data/tutor')>('@/data/tutor');
  const hnd = { path: 'HND' as const, subjects: ['hnd-swe-information-systems', 'hnd-swe-discrete-math'] };

  it('never pairs a chosen subject with a sample topic from another subject', () => {
    const prompts = tutorChipsFor(hnd, 'en', 'Discrete Mathematics').map((c) => c.prompt);
    expect(prompts.join(' ')).not.toMatch(/normalisation/i);
    expect(prompts[1]).toBe('Quiz me with 3 HND Discrete Mathematics questions, one at a time.');
  });

  it("uses the topic the student practised in that subject, and the path's sample with no subject chosen", () => {
    expect(tutorChipsFor(hnd, 'en', 'Discrete Mathematics', 'Graph theory')[0].prompt).toBe('Explain graph theory for HND Discrete Mathematics, step by step.');
    expect(tutorChipsFor(hnd, 'en')[0].prompt).toMatch(/database normalisation/);
  });
});
