/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { generateSpeech } from '@/server/speak';

const mockCreate = jest.fn<(request: { model: string }) => Promise<unknown>>();

jest.mock('@google/genai', () => ({
  ApiError: class ApiError extends Error {
    status = 0;
  },
  GoogleGenAI: class {
    interactions = { create: mockCreate };
  },
}));

const AUDIO = { steps: [{ content: [{ type: 'audio', data: 'A'.repeat(300) }] }] };
/** The route remembers failing models on globalThis (see model-health.ts); every test starts with a clean slate. */
const forgetModelHealth = () => {
  const store = globalThis as { __boshModelBlocked?: Map<string, number>; __boshModelStrikes?: Map<string, number>; __boshModelQuota?: Map<string, number> };
  store.__boshModelBlocked?.clear();
  store.__boshModelStrikes?.clear();
  store.__boshModelQuota?.clear();
};
const MAIN = 'gemini-3.8-flash-tts';
const LITE = 'gemini-3.8-flash-lite-tts';

describe('generateSpeech when the main model is out of quota', () => {
  beforeEach(() => {
    forgetModelHealth();
    jest.useFakeTimers();
    mockCreate.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('stops waiting for a model that is silent, and skips it from then on once its refusal arrives', async () => {
    let refuse!: (error: Error) => void;
    mockCreate.mockImplementation((request) => {
      if (request.model === 'gemini-3.8-flash-tts') return new Promise((_, reject) => (refuse = reject));
      return Promise.resolve(AUDIO);
    });

    // The main model says nothing, so the request gives up on it after the wait and uses the lite model.
    const first = generateSpeech('Hello there, student.');
    await jest.advanceTimersByTimeAsync(8_000);
    expect((await first).audio).toBe(AUDIO.steps[0].content[0].data);
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);

    // Much later Google's refusal arrives: it says to come back in more than an hour.
    refuse(new Error('429 Rate limit exceeded for model gemini-3.8-flash-tts (limit: 10 requests per day on Free Tier). Please retry in 1h19m59s'));
    await jest.advanceTimersByTimeAsync(5 * 60_000);

    // Five minutes on, the main model is still skipped (a plain timeout would have been forgiven after 90 seconds).
    mockCreate.mockClear();
    expect((await generateSpeech('Hello again.')).audio).toBe(AUDIO.steps[0].content[0].data);
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual(['gemini-3.8-flash-lite-tts']);
  });
});

describe('generateSpeech keeps one reading to one model', () => {
  beforeEach(() => {
    forgetModelHealth();
    mockCreate.mockReset();
    mockCreate.mockResolvedValue(AUDIO);
  });

  it('refuses a pinned request at once when that model has used up its quota', async () => {
    mockCreate.mockRejectedValueOnce(new Error('429 Rate limit exceeded (limit: 10 requests per day). Please retry in 1h0m0s'));
    await expect(generateSpeech('Quota sentence.', MAIN)).rejects.toMatchObject({ status: 429 });
    mockCreate.mockClear();
    await expect(generateSpeech('Quota sentence again.', MAIN)).rejects.toMatchObject({ status: 429 });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('says which model and voice made the clip', async () => {
    const clip = await generateSpeech('Hello there, student.');
    expect(clip.audio).toBe(AUDIO.steps[0].content[0].data);
    expect(clip.model).toBe(MAIN);
    expect(clip.voice).toBe('Sulafat');
  });

  it('asks only the pinned model, even when it is the backup one', async () => {
    const clip = await generateSpeech('Second sentence of the answer.', LITE);
    expect(clip.model).toBe(LITE);
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual([LITE]);
  });

  it('never hands a pinned request to the other model when the pinned one fails', async () => {
    mockCreate.mockRejectedValue(new Error('503 The model is overloaded'));
    await expect(generateSpeech('Third sentence of the answer.', MAIN)).rejects.toMatchObject({ status: 502 });
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual([MAIN]);
  });

  it('ignores a model name this server does not use, and the reply shows who answered', async () => {
    const clip = await generateSpeech('Fourth sentence of the answer.', 'some-old-model');
    expect(clip.model).toBe(MAIN);
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual([MAIN]);
  });
});
