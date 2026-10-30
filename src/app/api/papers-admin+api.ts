import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { isAdmin } from '@/server/moderation';
import { processingSummary, retryJobs } from '@/server/paper-processing';
import { PAPER_ID_RE } from '@/server/papers';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The owner's view of the paper worker (services/paper-worker). Only the people in ADMIN_USER_IDS; everyone else gets 403.
 *
 *   GET                                  -> ProcessingSummary (counts, progress by level and subject, recent errors)
 *   POST { action: 'retry', paperId? }   -> { retried: number }   failed / needs_review jobs (all, or one paper) back in the queue
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function owner(request: Request): Promise<Response | null> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return json({ error: 'not_configured', message: 'The library is not set up on the server yet.' }, 503);
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'forum');
  if (blocked) return blocked;
  return isAdmin(userId) ? null : json({ error: 'forbidden', message: 'Only the owner can do that.' }, 403);
}

function failure(error: unknown): Response {
  if (error instanceof DbError) {
    if (error.code === 'rejected') return json({ error: 'not_configured', message: 'Paper processing is not set up yet (run 0015_paper_processing.sql).' }, 503);
    return json({ error: error.code, message: error.message }, error.status);
  }
  console.error('[papers-admin] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const refused = await owner(request);
  if (refused) return refused;
  try {
    return json(await processingSummary());
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const refused = await owner(request);
  if (refused) return refused;
  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'That request was not valid.' }, 400);
  }
  if (body?.action !== 'retry') return json({ error: 'bad_request', message: 'Unknown action.' }, 400);
  const paperId = body.paperId ?? null;
  if (paperId !== null && (typeof paperId !== 'string' || !PAPER_ID_RE.test(paperId))) return json({ error: 'bad_request', message: 'That paper id is not valid.' }, 400);
  try {
    return json({ retried: await retryJobs(paperId) });
  } catch (error) {
    return failure(error);
  }
}
