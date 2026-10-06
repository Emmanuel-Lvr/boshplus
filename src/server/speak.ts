import { ApiError, GoogleGenAI } from '@google/genai';

import { TutorServerError } from './tutor-providers';

/** Tried in order: the fuller model sounds best and is usually quicker; the lite one is the backup. `TTS_MODEL` can list others. */
const MODELS = (process.env.TTS_MODEL ?? 'gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts').split(',').map((m) => m.trim()).filter(Boolean);
/** A warm, patient voice. Others to try: Achird (friendly), Aoede (breezy), Puck (upbeat), Kore (firm). */
const VOICE = process.env.TTS_VOICE ?? 'Sulafat';
/** The phone gives up on the first piece a little after this (see FIRST_PIECE_TIMEOUT_MS in src/lib/speech.ts). */
const TIMEOUT_MS = 8_000;

const STYLE = 'a warm, patient and encouraging teacher, speaking at a natural, relaxed pace with a friendly tone';

/**
 * Models that just ran out of quota or timed out, with the time they may be tried again. Without this every request
 * would wait for the failing model first, which on the free tier (10 voice requests a day) means a long wait each time.
 */
// Kept on globalThis so a development server that reloads this file for every request does not forget it.
const blockedUntil: Map<string, number> = ((globalThis as { __boshSpeakBlocked?: Map<string, number> }).__boshSpeakBlocked ??= new Map());
const strikes: Map<string, number> = ((globalThis as { __boshSpeakStrikes?: Map<string, number> }).__boshSpeakStrikes ??= new Map());

/** How long a model that timed out is skipped: 90 seconds the first time, then longer for as long as it keeps failing. */
export function timeoutBlockMs(strikeCount: number): number {
  return Math.min(90_000 * 3 ** Math.max(0, strikeCount - 1), 30 * 60_000);
}

/** Remembers why a model failed so the next request does not wait for it again. Never shortens a block that is already set. */
function noteFailure(model: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  let ms = 0;
  if (isQuotaError(error)) {
    ms = Math.min(retryDelayMs(message), 3 * 3600_000);
  } else if (/timed? ?out|abort/i.test(message)) {
    const count = (strikes.get(model) ?? 0) + 1;
    strikes.set(model, count);
    ms = timeoutBlockMs(count);
  }
  if (ms) blockedUntil.set(model, Math.max(blockedUntil.get(model) ?? 0, Date.now() + ms));
}

/** "Please retry in 1h40m39s" -> milliseconds; a sensible default when the message does not say. */
export function retryDelayMs(message: string): number {
  const m = message.match(/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return 10 * 60_000;
  return (Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) * 1000;
}

/** True for "429 Rate limit exceeded ..." / "quota" failures, whichever error class the SDK used. */
export function isQuotaError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return status === 429 || /^\s*429\b|rate limit|quota|RESOURCE_EXHAUSTED/i.test(message);
}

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

/** Turns one short piece of text into natural speech. Throws `TutorServerError` with wording that is safe to show. */
export async function generateSpeech(text: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: TIMEOUT_MS, retryOptions: { attempts: 1 } } });
  let last: unknown;
  const available = MODELS.filter((m) => (blockedUntil.get(m) ?? 0) < Date.now());
  if (!available.length) throw new TutorServerError('rate_limited', 'The natural voice has reached its limit for now.', 429);
  for (const model of available) {
    try {
      const request = ai.interactions.create({
        model,
        input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: VOICE }] },
      } as never);
      // A model that is out of quota can take far longer to say so (35 seconds has been seen) than a student will wait.
      // The wait is capped below, but when the refusal finally arrives it is still remembered, so the next request skips the model.
      request.catch((error: unknown) => {
        if (isQuotaError(error)) noteFailure(model, error);
      });
      // The SDK retries on its own for far longer than a student will wait, so the wait is capped here.
      const response = await withTimeout(request, TIMEOUT_MS);
      const audio = findAudio(response);
      if (audio) {
        strikes.delete(model);
        return audio;
      }
      last = new Error('no audio in the response');
    } catch (error) {
      last = error;
      // The interactions endpoint throws its own error class, so the quota is recognised by its message as well.
      noteFailure(model, error);
      const message = error instanceof Error ? error.message : String(error);
      const retryable = isQuotaError(error) || (error instanceof ApiError ? error.status >= 500 : /timed? ?out|abort|fetch|network|5\d\d/i.test(message));
      if (!retryable) break;
      console.warn(`[speak] ${model} unavailable, trying the next model`);
    }
  }
  if (isQuotaError(last)) throw new TutorServerError('rate_limited', 'The natural voice has reached its limit for now.', 429);
  if (last instanceof ApiError && (last.status === 401 || last.status === 403 || /API key|API_KEY/i.test(last.message))) {
    throw new TutorServerError('not_configured', 'The AI key on the server was rejected.', 503);
  }
  console.error('[speak] failure', last instanceof Error ? last.message : last);
  throw new TutorServerError('unavailable', 'The voice is not available right now.', 502);
}
