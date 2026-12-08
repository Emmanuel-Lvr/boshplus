import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { fetchBoard, parseLeagueQuery } from '@/server/league';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The Weekly League of one course.
 *
 *   GET ?path=GCE_AL[&week=last]  ->  { week: { number, from, to, endsAt }, total, rows: [{ rank, name, level, xp, mine }], you }
 *
 * `rows` is the top 50 students of the course who have joined, by XP earned this week. `you` is the caller (their rank even
 * when they are outside the top 50), or null when they have not joined. Needs `Authorization: Bearer <Clerk session token>`.
 * Joining and leaving is a setting of the student's own (`leagueJoined`, synced with the rest of their settings).
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function GET(request: Request) {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return json({ error: 'not_configured', message: 'The league is not set up on the server yet.' }, 503);
  }
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'forum');
  if (blocked) return blocked;

  const query = parseLeagueQuery(new URL(request.url).searchParams);
  if ('error' in query) return json({ error: 'bad_request', message: query.error }, 400);
  try {
    return json(await fetchBoard(userId, query.path, query.last ? Date.now() - 7 * 86400_000 : Date.now()));
  } catch (error) {
    if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[league] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
