import { CHALLENGE_TOPICS, writeChallenge, type ChallengeLanguage } from '@/server/challenge';
import { guard } from '@/server/guard';
import { hasKey, pickProvider, TutorServerError } from '@/server/tutor-providers';

/**
 * POST /api/challenge
 *   { language: 'python' | 'javascript' | 'cpp' | 'sql', level: 1 | 2 | 3, topic: <id from the fixed list>, avoid?: string[], french?: true }
 *     -> { challenge }
 *
 * Writes one coding challenge. The app runs the worked answer against the tests before it shows the task, so what is
 * returned here is only a candidate. Nothing the student types is sent: language, level and topic are picked from lists.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status });
const LANGUAGES: ChallengeLanguage[] = ['python', 'javascript', 'cpp', 'sql'];

export async function POST(request: Request) {
  let body: { language?: unknown; level?: unknown; topic?: unknown; avoid?: unknown; french?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const language = LANGUAGES.find((l) => l === body.language);
  const level = body.level === 1 || body.level === 2 || body.level === 3 ? body.level : null;
  const topicId = typeof body.topic === 'string' ? body.topic : '';
  const topic = CHALLENGE_TOPICS[topicId];
  if (!language || !level || !topic || !topic.languages.includes(language)) return json({ error: 'bad_request', message: 'Choose a language, a level and a topic from the list.' }, 400);

  const provider = pickProvider();
  if (!hasKey(provider)) {
    console.warn('[challenge] no AI key configured');
    return json({ error: 'not_configured', message: 'New challenges are not available right now. Please try again later.' }, 503);
  }
  const blocked = await guard(request, 'challenge');
  if (blocked) return blocked;

  const avoid = Array.isArray(body.avoid) ? body.avoid.filter((a): a is string => typeof a === 'string').slice(0, 30) : [];
  try {
    const challenge = await writeChallenge({ language, level, topic: topicId, avoid, french: body.french === true }, provider);
    return json({ challenge: { ...challenge, topicName: topic.name } });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[challenge] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
