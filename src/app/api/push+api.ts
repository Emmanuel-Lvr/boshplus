import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { applyPushChange, parsePushChange } from '@/server/push';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * Which phones get alerts. Needs `Authorization: Bearer <Clerk session token>`; a phone is only ever added to, or removed from,
 * the student the token proves.
 *
 *   POST { action: 'register', token, platform: 'ios' | 'android', language: 'en' | 'fr' }  -> { ok: true }
 *   POST { action: 'unregister', token }                                                    -> { ok: true }
 *
 * The alerts themselves are queued by the database and sent by the forum route (src/server/push.ts), never on a student's request.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const change = parsePushChange(body);
  if ('error' in change) return json({ error: 'bad_request', message: change.error }, 400);

  if (!authConfigFromEnv() || !dbConfigFromEnv()) return json({ error: 'not_configured', message: 'Alerts are not set up on the server yet.' }, 503);
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'sync');
  if (blocked) return blocked;

  try {
    await applyPushChange(userId, change);
    return json({ ok: true });
  } catch (error) {
    if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[push] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
