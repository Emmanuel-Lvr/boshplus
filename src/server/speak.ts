import { ApiError, GoogleGenAI } from '@google/genai';

import { isQuotaBlocked, isQuotaError, noteFailure, noteSuccess, retryDelayMs, timeoutBlockMs, usableModels, watchForLateRefusal } from './model-health';
import { TutorServerError } from './tutor-providers';

// Re-exported for the tests that cover them.
export { isQuotaError, retryDelayMs, timeoutBlockMs };

/** Tried in order: the fuller model sounds best and is usually quicker; the lite one is the backup. `TTS_MODEL` can list others. */
const MODELS = (process.env.TTS_MODEL ?? 'gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts').split(',').map((m) => m.trim()).filter(Boolean);
/** A warm, patient voice. Others to try: Achird (friendly), Aoede (breezy), Puck (upbeat), Kore (firm). */
const VOICE = process.env.TTS_VOICE ?? 'Sulafat';
/** The phone gives up on the first piece a little after this (see FIRST_PIECE_TIMEOUT_MS in src/lib/speech.ts). */
const TIMEOUT_MS = 8_000;

const STYLE = 'a warm, patient and encouraging teacher, speaking at a natural, relaxed pace with a friendly tone';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Request timed out')), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

interface AudioPart {
  type?: string;
  data?: string;
  mime_type?: string;
}

/** The base64 WAV in an Interactions response (24 kHz, 16-bit, mono, with its RIFF header). */
function findAudio(response: unknown): string | undefined {
  const steps = (response as { steps?: { content?: AudioPart[] }[] }).steps ?? [];
  for (const step of steps) {
    for (const part of step.content ?? []) {
      if (part.type === 'audio' && typeof part.data === 'string' && part.data.length > 100) return part.data;
    }
  }
  return undefined;
}

/** One made clip, and who made it: the app keeps every clip of one reading to a single model and voice. */
export interface SpeechClip {
  audio: string;
  model: string;
  voice: string;
}

/**
 * Turns one short piece of text into natural speech. Throws `TutorServerError` with wording that is safe to show.
 *
 * `pinned` is the model that made the earlier clips of the same reading. Two models sound different even when they are
 * asked for the same voice, so a pinned request is only ever made by that model: it is never handed to the other one.
 * It is tried even if it was recently slow (the student is half way through an answer), but not if its quota is gone.
 * A model name this server does not use is ignored, and the caller can see from the reply which model answered.
 */
export async function generateSpeech(text: string, pinned?: string): Promise<SpeechClip> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: TIMEOUT_MS, retryOptions: { attempts: 1 } } });
  let last: unknown;
  const pin = pinned && MODELS.includes(pinned) ? pinned : undefined;
  const available = pin ? (isQuotaBlocked(pin) ? [] : [pin]) : usableModels(MODELS);
  if (!available.length) throw new TutorServerError('rate_limited', 'The natural voice has reached its limit for now.', 429);
  for (const model of available) {
    try {
      const request = ai.interactions.create({
        model,
        input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: VOICE }] },
      } as never);
      // A model out of quota can take far longer to say so (35 seconds has been seen) than a student will wait.
      watchForLateRefusal(model, request);
      // The SDK retries on its own for far longer than a student will wait, so the wait is capped here.
      const response = await withTimeout(request, TIMEOUT_MS);
      const audio = findAudio(response);
      if (audio) {
        noteSuccess(model);
        return { audio, model, voice: VOICE };
      }
      last = new Error('no audio in the response');
    } catch (error) {
      last = error;
      // The interactions endpoint throws its own error class, so the quota is recognised by its message as well.
      noteFailure(model, error);
      const message = error instanceof Error ? error.message : String(error);
      const retryable = isQuotaError(error) || (error instanceof ApiError ? error.status >= 500 : /timed? ?out|abort|fetch|network|5\d\d/i.test(message));
      if (!retryable) break;
      if (available.length > 1) console.warn(`[speak] ${model} unavailable, trying the next model`);
    }
  }
  if (isQuotaError(last)) throw new TutorServerError('rate_limited', 'The natural voice has reached its limit for now.', 429);
  if (last instanceof ApiError && (last.status === 401 || last.status === 403 || /API key|API_KEY/i.test(last.message))) {
    throw new TutorServerError('not_configured', 'The AI key on the server was rejected.', 503);
  }
  console.error('[speak] failure', last instanceof Error ? last.message : last);
  throw new TutorServerError('unavailable', 'The voice is not available right now.', 502);
}
