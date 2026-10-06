import { ApiError, GoogleGenAI } from '@google/genai';

import { TutorServerError } from './tutor-providers';

const MODELS = (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map((m) => m.trim()).filter(Boolean);
const TIMEOUT_MS = 30_000;

const PROMPT =
  'Transcribe this voice note exactly as spoken. The student is asking a study question and may speak English, French or Cameroonian Pidgin English. ' +
  'Reply with only the transcript: no quotes, no labels, no commentary. If there is no speech, reply with an empty string.';

/** Models sometimes answer a silent recording with a placeholder such as "<noise>" or "[silence]": that means no speech. */
export function cleanTranscript(raw: string): string {
  const text = raw.trim().replace(/^["“]|["”]$/g, '').trim();
  return /^[<[(][^>\])]{0,40}[>\])]\.?$/.test(text) ? '' : text;
}

/** Turns a short voice note into text with Gemini. Throws `TutorServerError` with wording that is safe to show the student. */
export async function transcribe(audioBase64: string, mimeType: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: TIMEOUT_MS } });
  let last: unknown;
  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { data: audioBase64, mimeType } }, { text: PROMPT }] }],
        config: { maxOutputTokens: 800 },
      });
      return cleanTranscript(response.text ?? '');
    } catch (error) {
      last = error;
      const retryable = error instanceof ApiError ? error.status === 429 || error.status >= 500 : error instanceof Error && /timed? ?out|fetch|network/i.test(error.message);
      if (!retryable) break;
      console.warn(`[transcribe] ${model} unavailable, trying the next model`);
    }
  }
  if (last instanceof ApiError) {
    if (last.status === 401 || last.status === 403 || /API key|API_KEY/i.test(last.message)) throw new TutorServerError('not_configured', 'The AI key on the server was rejected.', 503);
    if (last.status === 429) throw new TutorServerError('rate_limited', 'Too many voice notes right now. Try again in a moment.', 429);
    if (last.status >= 500) throw new TutorServerError('unavailable', 'I could not listen just now. Please try again.', 502);
  }
  console.error('[transcribe] failure', last instanceof Error ? last.message : last);
  throw new TutorServerError('server', 'I could not understand that voice note. Please try again.', 500);
}
