import Anthropic from '@anthropic-ai/sdk';
import { ApiError, GoogleGenAI } from '@google/genai';

export type Provider = 'gemini' | 'claude';
export type Turn = { role: 'user' | 'assistant'; content: string };

const MAX_TOKENS = 1500;

/** A failure with a status and wording that is safe to show the student. */
export class TutorServerError extends Error {
  constructor(
    readonly code: 'not_configured' | 'rate_limited' | 'unavailable' | 'empty' | 'server',
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Which AI answers. `TUTOR_PROVIDER` wins when set; otherwise Gemini if a Gemini key exists, then Claude,
 * and Gemini (the free option) when nothing is configured yet.
 */
export function pickProvider(env: Record<string, string | undefined> = process.env): Provider {
  if (env.TUTOR_PROVIDER === 'gemini' || env.TUTOR_PROVIDER === 'claude') return env.TUTOR_PROVIDER;
  if (env.GEMINI_API_KEY || env.GOOGLE_API_KEY) return 'gemini';
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return 'claude';
  return 'gemini';
}

export const keyName = (provider: Provider) => (provider === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY');

export const hasKey = (provider: Provider, env: Record<string, string | undefined> = process.env): boolean =>
  provider === 'gemini' ? !!(env.GEMINI_API_KEY || env.GOOGLE_API_KEY) : !!(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);

/** Asks the chosen provider and returns Ollie's reply text. Throws `TutorServerError` for anything the student should see. */
export interface ReplyOptions {
  /** Output limit; the tutor chat uses a small default, question sets need more. */
  maxTokens?: number;
  /** Ask the model for a JSON answer (Gemini's JSON mode). */
  json?: boolean;
  /** How long to wait for one model before trying the next. */
  timeoutMs?: number;
}

export function generateReply(provider: Provider, system: string, messages: Turn[], options: ReplyOptions = {}): Promise<string> {
  return provider === 'gemini' ? askGemini(system, messages, options) : askClaude(system, messages, options);
}

const REFUSAL = "I can't help with that one, but I'm happy to help with your studies. What would you like to work on?";

/**
 * Like `generateReply`, but hands over the answer as it is written (`onText` gets each new piece) and stops as soon as
 * `signal` aborts (the student pressed Stop or left). Returns the whole text. With Gemini the pieces are the model's own;
 * the Claude path sends its finished answer as one piece.
 */
export async function streamReply(provider: Provider, system: string, messages: Turn[], onText: (piece: string) => void, options: ReplyOptions & { signal?: AbortSignal } = {}): Promise<string> {
  if (provider === 'claude') {
    const text = await askClaude(system, messages, options);
    onText(text);
    return text;
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: options.timeoutMs ?? GEMINI_TIMEOUT_MS } });
  let last: unknown;
  for (const model of GEMINI_MODELS) {
    let sent = '';
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        config: { systemInstruction: system, maxOutputTokens: options.maxTokens ?? MAX_TOKENS, abortSignal: options.signal },
      });
      for await (const chunk of stream) {
        if (options.signal?.aborted) break;
        if (chunk.promptFeedback?.blockReason) {
          if (!sent) onText(REFUSAL);
          return sent || REFUSAL;
        }
        const piece = chunk.text ?? '';
        if (piece) {
          sent += piece;
          onText(piece);
        }
      }
      if (sent.trim() || options.signal?.aborted) return sent;
      last = new TutorServerError('empty', 'Ollie had nothing to say. Please try again.', 502);
    } catch (error) {
      if (options.signal?.aborted) return sent;
      last = error;
      // Once the student has seen part of an answer, another model cannot quietly take over: the error is reported.
      if (sent || !retryable(error)) break;
      console.warn(`[tutor] ${model} unavailable, trying the next model`);
    }
  }
  if (last instanceof TutorServerError) throw last;
  throw fromGoogle(last);
}

/* ------------------------------------------------------------------ Gemini */

/** Tried in order. The light model first: it answers in about a second; the bigger one is the backup. `GEMINI_MODEL` can list others, comma separated. */
const GEMINI_MODELS = (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map((m) => m.trim()).filter(Boolean);
/** A model that has not answered in this long is given up on, so the next one can try. */
const GEMINI_TIMEOUT_MS = 20_000;

/** True for failures worth trying another model for: overload, rate limit, timeouts and network trouble. */
const retryable = (e: unknown) => (e instanceof ApiError ? e.status === 429 || e.status >= 500 : e instanceof Error && /timed? ?out|fetch|network/i.test(e.message));

async function askGemini(system: string, messages: Turn[], options: ReplyOptions): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: options.timeoutMs ?? GEMINI_TIMEOUT_MS } });
  let last: unknown;
  for (const model of GEMINI_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        // Gemini calls the assistant "model".
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        config: { systemInstruction: system, maxOutputTokens: options.maxTokens ?? MAX_TOKENS, ...(options.json ? { responseMimeType: 'application/json' } : {}) },
      });
      if (response.promptFeedback?.blockReason) return REFUSAL;
      const text = response.text?.trim();
      if (text) return text;
      last = new TutorServerError('empty', 'Ollie had nothing to say. Please try again.', 502);
    } catch (error) {
      last = error;
      if (!retryable(error)) break;
      console.warn(`[tutor] ${model} unavailable, trying the next model`);
    }
  }
  if (last instanceof TutorServerError) throw last;
  throw fromGoogle(last);
}

function fromGoogle(error: unknown): TutorServerError {
  if (error instanceof ApiError) {
    // 400 covers an invalid key as well as a bad request; Google reports both as API_KEY_INVALID / 400.
    if (error.status === 401 || error.status === 403 || /API key|API_KEY/i.test(error.message)) {
      return new TutorServerError('not_configured', 'The AI tutor key on the server was rejected.', 503);
    }
    if (error.status === 429) return new TutorServerError('rate_limited', 'Ollie is very busy right now. Try again in a moment.', 429);
    if (error.status >= 500) return new TutorServerError('unavailable', 'Ollie could not reach his books. Please try again.', 502);
    console.error('[tutor] gemini error', error.status, error.message);
    return new TutorServerError('server', 'Something went wrong. Please try again.', 500);
  }
  if (error instanceof TypeError || (error instanceof Error && /timed? ?out/i.test(error.message))) return new TutorServerError('unavailable', 'Ollie could not reach his books. Check the connection and try again.', 502);
  console.error('[tutor] gemini failure', error instanceof Error ? error.message : error);
  return new TutorServerError('server', 'Something went wrong. Please try again.', 500);
}

/* ------------------------------------------------------------------ Claude */

/**
 * How long one try at a Claude answer may take: half a minute to start, plus time to write as many tokens as were asked for
 * (40 a second, slower than Claude really writes). The SDK's own default is ten minutes per try, so a stuck connection
 * would hold the student and a server function far past any useful wait; overloaded or dropped calls are still retried by
 * the SDK. `timeoutMs` (tuned for Gemini's light model) only ever raises this, never lowers it, so long answers keep their
 * full length.
 */
const claudeTimeoutMs = (options: ReplyOptions) => Math.max(30_000 + (options.maxTokens ?? MAX_TOKENS) * 25, options.timeoutMs ?? 0);

async function askClaude(system: string, messages: Turn[], options: ReplyOptions): Promise<string> {
  const effort = (['low', 'medium', 'high'] as const).find((e) => e === process.env.TUTOR_EFFORT) ?? 'medium';
  try {
    const client = new Anthropic({ timeout: claudeTimeoutMs(options) });
    const response = await client.beta.messages.create({
      model: process.env.CLAUDE_MODEL ?? 'claude-opus-5-5',
      max_tokens: options.maxTokens ?? MAX_TOKENS,
      betas: ['server-side-fallback-2026-07-01'],
      // If a safety classifier declines, the API retries on a fallback model inside the same call.
      fallbacks: 'default',
      output_config: { effort },
      system,
      messages,
    });
    if (response.stop_reason === 'refusal') return REFUSAL;
    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('\n\n')
      .trim();
    if (!text) throw new TutorServerError('empty', 'Ollie had nothing to say. Please try again.', 502);
    return text;
  } catch (error) {
    if (error instanceof TutorServerError) throw error;
    if (error instanceof Anthropic.AuthenticationError) throw new TutorServerError('not_configured', 'The AI tutor key on the server was rejected.', 503);
    if (error instanceof Anthropic.RateLimitError) throw new TutorServerError('rate_limited', 'Ollie is very busy right now. Try again in a moment.', 429);
    if (error instanceof Anthropic.APIConnectionError) throw new TutorServerError('unavailable', 'Ollie could not reach his books. Check the connection and try again.', 502);
    console.error('[tutor] claude failure', error instanceof Error ? error.message : error);
    throw new TutorServerError('server', 'Something went wrong. Please try again.', 500);
  }
}
