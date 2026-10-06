import { transcribe } from '@/server/transcribe';
import { hasKey, TutorServerError } from '@/server/tutor-providers';

/**
 * POST /api/transcribe  { audio: <base64>, mimeType }  ->  { text }
 *
 * Server only: the Gemini key never reaches the app. Voice notes are short (the app stops at one minute), so the
 * size limit is small. Rate limited per client, in memory (resets when the server restarts).
 */

const MAX_BASE64_CHARS = 6_000_000; // about 4.5 MB of audio
const RATE_PER_MINUTE = 10;
const ALLOWED_TYPES = new Set(['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/wav', 'audio/3gpp', 'audio/webm']);

const hits = new Map<string, number[]>();
function limited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > RATE_PER_MINUTE;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function POST(request: Request) {
  if (!hasKey('gemini')) {
    console.warn('[transcribe] no GEMINI_API_KEY configured');
    return json({ error: 'not_configured', message: 'Voice questions need the Gemini key on the server. Type your question for now.' }, 503);
  }
  if (limited(request.headers.get('x-forwarded-for') ?? 'local')) {
    return json({ error: 'rate_limited', message: 'Too many voice notes. Try again in a minute.' }, 429);
  }

  let body: { audio?: unknown; mimeType?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  if (typeof body.audio !== 'string' || !body.audio || body.audio.length > MAX_BASE64_CHARS || typeof body.mimeType !== 'string' || !ALLOWED_TYPES.has(body.mimeType)) {
    return json({ error: 'bad_request', message: 'That voice note could not be used.' }, 400);
  }

  try {
    return json({ text: await transcribe(body.audio, body.mimeType) });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
