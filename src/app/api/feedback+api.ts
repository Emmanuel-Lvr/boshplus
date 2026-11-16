import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { feedbackDb, parseFeedback } from '@/server/feedback';
import { guard } from '@/server/guard';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * "Rate the app" feedback (supabase/migrations/0024_app_feedback.sql). Needs `Authorization: Bearer <Clerk session token>`.
 *
 *   POST { stars: 1-5, topics: string[], note?: string, platform?: 'ios' | 'android' | 'web' }   -> { ok: true }
 *
 * At least one topic or a note. Refusals come back as { error: <code>, message } with a status.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return json({ error: 'not_configured', message: 'Feedback is not set up on the server yet.' }, 503);
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'forum');
  if (blocked) return blocked;
  const body = await request.json().catch(() => null);
  const input = parseFeedback(body);
  if (!input) return json({ error: 'bad_request', message: 'Pick something to fix or write a note.' }, 400);
  try {
    const sent = await feedbackDb.send(userId, input);
    if ('error' in sent) return json({ error: sent.error, message: sent.error === 'slow_down' ? 'Thank you! That is enough notes for today.' : 'That did not work. Please try again.' }, sent.error === 'slow_down' ? 429 : 400);
    return json({ ok: true });
  } catch (error) {
    if (error instanceof DbError) return json({ error: 'not_configured', message: 'Feedback is not set up on the server yet.' }, 503);
    throw error;
  }
}
