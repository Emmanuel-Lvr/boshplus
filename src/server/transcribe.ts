import { ApiError, GoogleGenAI } from '@google/genai';

import { noteFailure, noteSuccess, slowModelToRetry, usableModels, watchForLateRefusal } from './model-health';
import { TutorServerError } from './tutor-providers';

const MODELS = (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map((m) => m.trim()).filter(Boolean);
/**
 * One model is given this long. A healthy one takes 1 to 3 seconds for a short note (a one-minute note a little more),
 * so a longer wait only means the model is stuck; the next one is tried instead.
 */
const TIMEOUT_MS = 12_000;
/** When the first model has not answered in this long, the next one starts too and the first answer wins. */
const HEDGE_MS = 5_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Request timed out')), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

const PROMPT =
  'Transcribe this voice note exactly as spoken. The student is asking a study question and may speak English, French or Cameroonian Pidgin English. ' +
  'Reply with only the transcript: no quotes, no labels, no commentary. If there is no speech, reply with an empty string.';

/**
 * Models sometimes answer a silent recording with a placeholder such as "<noise>" or "[silence]", or with a bare
 * timestamp such as "00:00": that means no speech.
 */
export function cleanTranscript(raw: string): string {
  const text = raw.trim().replace(/^["“]|["”]$/g, '').trim();
  if (/^[<[(][^>\])]{0,40}[>\])]\.?$/.test(text)) return '';
  if (/^\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\.?$/.test(text)) return '';
  return text;
}

/** Failures worth trying another model for: overload, rate limit, timeouts and network trouble. */
const retryable = (error: unknown) =>
  error instanceof ApiError ? error.status === 429 || error.status >= 500 : error instanceof Error && /timed? ?out|fetch|network|429|quota/i.test(error.message);

/**
 * Asks the models in order, but does not sit waiting for a slow one: after `hedgeMs` the next model starts as well
 * (at once when the current one fails), and the first answer wins. A model that is merely slow costs a few seconds,
 * not its whole time limit. Rejects with the last error when none answers, or at once for an error no model could fix.
 */
export function firstToAnswer(models: string[], attempt: (model: string) => Promise<string>, hedgeMs = HEDGE_MS): Promise<string> {
  return new Promise((resolve, reject) => {
    let next = 0;
    let running = 0;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (done: () => void) => {
      settled = true;
      clearTimeout(timer);
      done();
    };
    const start = () => {
      clearTimeout(timer);
      if (settled || next >= models.length) return;
      const model = models[next++];
      running++;
      if (next < models.length) timer = setTimeout(start, hedgeMs);
      attempt(model).then(
        (text) => {
          if (!settled) finish(() => resolve(text));
        },
        (error: unknown) => {
          running--;
          if (settled) return;
          if (!retryable(error)) return finish(() => reject(error));
          console.warn(`[transcribe] ${model} unavailable${next < models.length ? ', trying the next model' : ''}`);
          if (next < models.length) start();
          else if (running === 0) finish(() => reject(error));
        },
      );
    };
    start();
  });
}

/** Turns a short voice note into text with Gemini. Throws `TutorServerError` with wording that is safe to show the student. */
export async function transcribe(audioBase64: string, mimeType: string): Promise<string> {
  // The SDK would otherwise retry a refused request on its own for far longer than a student will wait.
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: TIMEOUT_MS, retryOptions: { attempts: 1 } } });
  let models = usableModels(MODELS);
  if (!models.length) {
    // Every model has a block on it. If one was blocked only for being slow, a voice note (which has no other way
    // through) tries it again rather than telling the student the limit is reached.
    const slow = slowModelToRetry(MODELS);
    if (!slow) throw new TutorServerError('rate_limited', 'Voice questions have reached their limit for now. Please type your question.', 429);
    models = [slow];
  }

  const attempt = async (model: string): Promise<string> => {
    try {
      const request = ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { data: audioBase64, mimeType } }, { text: PROMPT }] }],
        config: { maxOutputTokens: 800 },
      });
      // A model out of quota can take far longer to say so than we wait; remember it when it does.
      watchForLateRefusal(model, request);
      const response = await withTimeout(request, TIMEOUT_MS);
      noteSuccess(model);
      return cleanTranscript(response.text ?? '');
    } catch (error) {
      noteFailure(model, error);
      throw error;
    }
  };

  let last: unknown;
  try {
    return await firstToAnswer(models, attempt);
  } catch (error) {
    last = error;
  }
  if (last instanceof ApiError) {
    if (last.status === 401 || last.status === 403 || /API key|API_KEY/i.test(last.message)) throw new TutorServerError('not_configured', 'The AI key on the server was rejected.', 503);
    if (last.status === 429) throw new TutorServerError('rate_limited', 'Too many voice notes right now. Try again in a moment.', 429);
    if (last.status >= 500) throw new TutorServerError('unavailable', 'I could not listen just now. Please try again.', 502);
  }
  if (last instanceof Error && /timed? ?out/i.test(last.message)) throw new TutorServerError('unavailable', 'I could not listen just now. Please try again.', 502);
  console.error('[transcribe] failure', last instanceof Error ? last.message : last);
  throw new TutorServerError('server', 'I could not understand that voice note. Please try again.', 500);
}
