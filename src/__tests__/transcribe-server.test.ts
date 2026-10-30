/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ApiError } from '@google/genai';

import { firstToAnswer, transcribe } from '@/server/transcribe';
import { TutorServerError } from '@/server/tutor-providers';

const mockGenerate = jest.fn<(request: { model: string }) => Promise<unknown>>();

jest.mock('@google/genai', () => ({
  ApiError: class ApiError extends Error {
    status = 0;
  },
  GoogleGenAI: class {
    models = { generateContent: mockGenerate };
  },
}));

const apiError = (message: string, status: number) => Object.assign(new ApiError({ message, status } as never), { message, status });
const quotaError = (message: string) => apiError(message, 429);
const models = () => mockGenerate.mock.calls.map(([request]) => request.model);
const TEXT = 'How do I factorise x squared minus nine?';

describe('firstToAnswer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts the next model when the first is slow, and takes whichever answers first', async () => {
    const started: string[] = [];
    const attempt = (model: string) => {
      started.push(model);
      return model === 'slow' ? new Promise<string>(() => {}) : Promise.resolve('from-backup');
    };
    const result = firstToAnswer(['slow', 'backup'], attempt, 5_000);
    await jest.advanceTimersByTimeAsync(4_999);
    expect(started).toEqual(['slow']);
    await jest.advanceTimersByTimeAsync(1);
    expect(await result).toBe('from-backup');
    expect(started).toEqual(['slow', 'backup']);
  });

  it('starts the next model at once when the first fails', async () => {
    const attempt = (model: string) => (model === 'first' ? Promise.reject(quotaError('429 busy')) : Promise.resolve('second'));
    expect(await firstToAnswer(['first', 'second'], attempt, 5_000)).toBe('second');
  });

  it('does not try another model for an error no model could fix', async () => {
    const attempt = jest.fn((_model: string) => Promise.reject(apiError('API key not valid', 400)));
    await expect(firstToAnswer(['a', 'b'], attempt, 5_000)).rejects.toMatchObject({ status: 400 });
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});

// These run one after another on purpose: what the server learns about a model in one carries into the next.
describe('transcribe when the first model is out of quota', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockGenerate.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not wait for a silent model, and skips it from then on once its refusal arrives', async () => {
    let refuse!: (error: Error) => void;
    mockGenerate.mockImplementation((request) => {
      if (request.model === 'gemini-3.5-flash-lite') return new Promise((_, reject) => (refuse = reject));
      return Promise.resolve({ text: ` "${TEXT}" ` });
    });

    let answered = false;
    const first = transcribe('AAAA', 'audio/mp4').then((text) => {
      answered = true;
      return text;
    });
    // Not after the 12 second time limit: the backup model starts after 5 seconds and answers.
    await jest.advanceTimersByTimeAsync(5_000);
    expect(answered).toBe(true);
    expect(await first).toBe(TEXT);
    expect(models()).toEqual(['gemini-3.5-flash-lite', 'gemini-3.8-flash']);

    // Google's refusal arrives long after: it says to come back in over an hour.
    refuse(quotaError('429 Rate limit exceeded for model gemini-3.5-flash-lite. Please retry in 1h19m59s'));
    await jest.advanceTimersByTimeAsync(5 * 60_000);

    mockGenerate.mockClear();
    expect(await transcribe('AAAA', 'audio/mp4')).toBe(TEXT);
    expect(models()).toEqual(['gemini-3.8-flash']);
  });

  it('tries a model again that was only slow, instead of telling the student the limit is reached', async () => {
    // The only usable model stalls: the voice note fails after its time limit and the model gets a short block.
    mockGenerate.mockImplementation(() => new Promise(() => {}));
    const stalled = transcribe('AAAA', 'audio/mp4').catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(12_000);
    expect(await stalled).toMatchObject({ code: 'unavailable', status: 502 });

    // Right after, with every model blocked, it is tried again: a stall is not a quota.
    mockGenerate.mockReset();
    mockGenerate.mockResolvedValue({ text: TEXT });
    expect(await transcribe('AAAA', 'audio/mp4')).toBe(TEXT);
    expect(models()).toEqual(['gemini-3.8-flash']);
  });

  it('fails at once, without asking Google, when every model is out of quota', async () => {
    mockGenerate.mockImplementation(() => Promise.reject(quotaError('429 Rate limit exceeded. Please retry in 2h0m0s')));
    await expect(transcribe('AAAA', 'audio/mp4')).rejects.toMatchObject({ code: 'rate_limited' });

    mockGenerate.mockClear();
    const error = await transcribe('AAAA', 'audio/mp4').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TutorServerError);
    expect(error).toMatchObject({ code: 'rate_limited', status: 429 });
    expect(mockGenerate).not.toHaveBeenCalled();
  });
});
