import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { isId } from '@/server/community';
import { guard } from '@/server/guard';
import { decide, isAdmin, isDecision, reviewQueue } from '@/server/moderation';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The owner's moderation queue. Only the people listed in the server's ADMIN_USER_IDS may use it; everyone else gets 403.
 *
 *   GET ?check=1                   -> { admin: boolean }        (anyone signed in: does the app show the Moderation row?)
 *   GET                            -> { items }                 reported and hidden posts and replies, most urgent first
 *   POST { kind, id, action }      -> { ok: true }              action: 'keep' (show it, clear its reports) or 'remove' (delete it)
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function caller(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return { response: json({ error: 'not_configured', message: 'The community is not set up on the server yet.' }, 503) };
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, 'forum');
  return blocked ? { response: blocked } : { userId };
}

const forbidden = () => json({ error: 'forbidden', message: 'Only the owner can do that.' }, 403);

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[moderation] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  if (new URL(request.url).searchParams.get('check') !== null) return json({ admin: isAdmin(who.userId) });
  if (!isAdmin(who.userId)) return forbidden();
  try {
    return json({ items: await reviewQueue() });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  if (!isAdmin(who.userId)) return forbidden();
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  if ((body.kind !== 'post' && body.kind !== 'reply') || !isId(body.id) || !isDecision(body.action)) return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  try {
    const result = await decide(body.kind, body.id, body.action);
    return result.ok ? json({ ok: true }) : json({ error: result.error, message: 'That is no longer there.' }, result.error === 'not_found' ? 404 : 400);
  } catch (error) {
    return failure(error);
  }
}
