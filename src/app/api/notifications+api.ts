import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { applyChange, listInbox, parseChange, parseInboxQuery, unreadCount } from '@/server/notifications';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The student's notifications inbox. Every call needs `Authorization: Bearer <Clerk session token>`; the inbox is whoever the
 * token proves, and a student can only ever see or change their own.
 *
 *   GET  ?before=<iso>                  -> { items, next, unread }   newest first, 20 a page
 *   GET  ?count=1                       -> { unread }                just the number for the bell
 *   POST { action: 'read', ids: [...] } -> { unread }                mark some read (leave `ids` out to mark all read)
 *   POST { action: 'delete', id }       -> { unread }                remove one
 *   POST { action: 'clear' }            -> { unread }                empty the inbox
 *   POST { action: 'badge', id }        -> { unread }                a Profile badge the student earned, into their own inbox
 *   POST { action: 'goal', week, minutes, goal } -> { unread }       their weekly study-time goal reached, into their own inbox
 *   POST { action: 'league', path }     -> { unread }                last week's league result, worked out by the database
 *
 * Notifications are written by database triggers when something happens in the forum (a reply, a chosen answer, a like) and by
 * the owner's `notif_announce(...)`, so a student cannot send one to anyone else. The only ones the app asks for are about the
 * student themself (a badge, a weekly goal), carry codes rather than words, and land in their own inbox only.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function caller(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'Notifications are not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  // No AI is involved, so this shares the forum's generous limits.
  const blocked = await guard(request, 'forum');
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[notifications] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    if (params.get('count') !== null) return json({ unread: await unreadCount(who.userId) });
    const query = parseInboxQuery(params);
    if ('error' in query) return json({ error: 'bad_request', message: query.error }, 400);
    return json(await listInbox(who.userId, query));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const change = parseChange(body);
  if ('error' in change) return json({ error: 'bad_request', message: change.error }, 400);

  const who = await caller(request);
  if ('response' in who) return who.response;
  try {
    const result = await applyChange(who.userId, change);
    return result.ok ? json({ unread: result.unread }) : json({ error: 'not_found', message: 'That notification is no longer there.' }, 404);
  } catch (error) {
    return failure(error);
  }
}
