import { parseProfile, systemPromptFor, type TutorProfileInput } from '@/server/tutor-prompt';
import { generateReply, hasKey, keyName, pickProvider, TutorServerError, type Turn } from '@/server/tutor-providers';

/**
 * POST /api/tutor  { profile, messages: [{ role, content }] }  ->  { reply }
 *
 * Runs on the server only: the AI key never reaches the app bundle. The system prompt is built here from a
 * validated academic profile, so the app cannot choose its own instructions. The provider (Gemini or Claude)
 * is picked from the environment: see `pickProvider` and `.env.example`.
 */

const MAX_TURNS = 20;
const MAX_CHARS = 4000;
/** Requests allowed per client per minute. In memory: it resets when the server restarts. */
const RATE_PER_MINUTE = 12;

const hits = new Map<string, number[]>();

function limited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > RATE_PER_MINUTE;
}

/** Keeps only well-formed turns, starting and ending with the student, within size limits. */
function cleanTurns(input: unknown): Turn[] {
  if (!Array.isArray(input)) return [];
  const turns: Turn[] = [];
  for (const item of input) {
    const t = item as { role?: unknown; content?: unknown };
    if ((t.role !== 'user' && t.role !== 'assistant') || typeof t.content !== 'string') continue;
    const content = t.content.trim().slice(0, MAX_CHARS);
    if (content) turns.push({ role: t.role, content });
  }
  const recent = turns.slice(-MAX_TURNS);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  return recent;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function POST(request: Request) {
  const provider = pickProvider();
  if (!hasKey(provider)) {
    // The variable name helps while developing; students only ever see the plain message.
    const detail = process.env.NODE_ENV === 'production' ? '' : ` (the server has no ${keyName(provider)})`;
    console.warn(`[tutor] no ${keyName(provider)} configured`);
    return json({ error: 'not_configured', message: `Professor Ollie is not available right now. Please try again later.${detail}` }, 503);
  }
  if (limited(request.headers.get('x-forwarded-for') ?? 'local')) {
    return json({ error: 'rate_limited', message: 'Ollie needs a short break. Try again in a minute.' }, 429);
  }

  let body: { profile?: TutorProfileInput; messages?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const profile = parseProfile(body.profile);
  const messages = cleanTurns(body.messages);
  if (!profile || messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    return json({ error: 'bad_request', message: 'Missing academic profile or question.' }, 400);
  }

  try {
    return json({ reply: await generateReply(provider, systemPromptFor(profile), messages) });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[tutor] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
