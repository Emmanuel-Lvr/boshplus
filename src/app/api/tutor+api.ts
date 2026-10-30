import { splitFollowUps } from '@/server/followups';
import { guard } from '@/server/guard';
import { parseProfile, systemPromptFor, type TutorProfileInput } from '@/server/tutor-prompt';
import { generateReply, hasKey, keyName, pickProvider, TutorServerError, type Turn } from '@/server/tutor-providers';

/**
 * POST /api/tutor  { profile, messages: [{ role, content }] }  ->  { reply, followUps }
 *
 * Runs on the server only: the AI key never reaches the app bundle. The system prompt is built here from a
 * validated academic profile, so the app cannot choose its own instructions. The provider (Gemini or Claude)
 * is picked from the environment: see `pickProvider` and `.env.example`.
 */

const MAX_TURNS = 20;
const MAX_CHARS = 4000;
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
  const blocked = await guard(request, 'tutor');
  if (blocked) return blocked;

  let body: { profile?: TutorProfileInput; messages?: unknown; language?: unknown; mode?: unknown; focus?: unknown };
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
    const raw = await generateReply(provider, systemPromptFor(profile, {
      language: body.language === 'fr' ? 'fr' : 'en',
      mode: body.mode === 'direct' ? 'direct' : 'guided',
      focus: typeof body.focus === 'string' && profile.subjects.includes(body.focus) ? body.focus : undefined,
    }), messages);
    // The suggestions Ollie wrote for this answer come back separately, so the student never sees the block itself.
    const answer = splitFollowUps(raw);
    if (!answer.reply) return json({ error: 'empty', message: 'Ollie had nothing to say. Please try again.' }, 502);
    return json(answer);
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[tutor] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
