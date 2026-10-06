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

describe('generateSpeech when the main model is out of quota', () => {
  beforeEach(() => {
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
    expect(await first).toBe(AUDIO.steps[0].content[0].data);
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);

    // Much later Google's refusal arrives: it says to come back in more than an hour.
    refuse(new Error('429 Rate limit exceeded for model gemini-3.8-flash-tts (limit: 10 requests per day on Free Tier). Please retry in 1h19m59s'));
    await jest.advanceTimersByTimeAsync(5 * 60_000);

    // Five minutes on, the main model is still skipped (a plain timeout would have been forgiven after 90 seconds).
    mockCreate.mockClear();
    expect(await generateSpeech('Hello again.')).toBe(AUDIO.steps[0].content[0].data);
    expect(mockCreate.mock.calls.map(([r]) => r.model)).toEqual(['gemini-3.8-flash-lite-tts']);
  });
});
