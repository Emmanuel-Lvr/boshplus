import { guard } from '@/server/guard';
import { generateSpeech } from '@/server/speak';
import { hasKey, TutorServerError } from '@/server/tutor-providers';

/**
 * POST /api/speak  { text, model? }  ->  { audio: <base64 WAV, 24 kHz mono 16-bit>, model, voice }
 *
 * One short piece of text (the app sends an answer a sentence or two at a time) is turned into natural speech with
 * Gemini. Server only: the key never reaches the app. Limits live in src/server/guard.ts.
 */

const MAX_CHARS = 700;
const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function POST(request: Request) {
  if (!hasKey('gemini')) return json({ error: 'not_configured', message: 'The natural voice needs the Gemini key on the server.' }, 503);
  const blocked = await guard(request, 'speak');
  if (blocked) return blocked;

  let body: { text?: unknown; model?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
  if (text.length < 2 || text.length > MAX_CHARS) return json({ error: 'bad_request', message: 'That text cannot be read aloud.' }, 400);

  try {
    // `model` is the one that made the earlier clips of this reading: the answer to a pinned request always names its maker.
    const pinned = typeof body.model === 'string' && body.model.length <= 100 ? body.model : undefined;
    return json({ ...(await generateSpeech(text, pinned)) });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    return json({ error: 'server', message: 'Something went wrong.' }, 500);
  }
}
