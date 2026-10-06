import { ApiError, GoogleGenAI } from '@google/genai';

import { TutorServerError } from './tutor-providers';

/** Tried in order: the fuller model sounds best and is usually quicker; the lite one is the backup. `TTS_MODEL` can list others. */
const MODELS = (process.env.TTS_MODEL ?? 'gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts').split(',').map((m) => m.trim()).filter(Boolean);
/** A warm, patient voice. Others to try: Achird (friendly), Aoede (breezy), Puck (upbeat), Kore (firm). */
const VOICE = process.env.TTS_VOICE ?? 'Sulafat';
const TIMEOUT_MS = 12_000;

const STYLE = 'a warm, patient and encouraging teacher, speaking at a natural, relaxed pace with a friendly tone';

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
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY, httpOptions: { timeout: TIMEOUT_MS } });
  let last: unknown;
  for (const model of MODELS) {
    try {
      const response = await ai.interactions.create({
        model,
        input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: VOICE }] },
      } as never);
      const audio = findAudio(response);
      if (audio) return audio;
      last = new Error('no audio in the response');
    } catch (error) {
      last = error;
      const retryable = error instanceof ApiError ? error.status === 429 || error.status >= 500 : error instanceof Error && /timed? ?out|abort|fetch|network/i.test(error.message);
      if (!retryable) break;
      console.warn(`[speak] ${model} unavailable, trying the next model`);
    }
  }
  if (last instanceof ApiError) {
    if (last.status === 401 || last.status === 403 || /API key|API_KEY/i.test(last.message)) throw new TutorServerError('not_configured', 'The AI key on the server was rejected.', 503);
    if (last.status === 429) throw new TutorServerError('rate_limited', 'The voice is busy. Try again in a moment.', 429);
  }
  console.error('[speak] failure', last instanceof Error ? last.message : last);
  throw new TutorServerError('unavailable', 'The voice is not available right now.', 502);
}
