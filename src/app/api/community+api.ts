import { authConfigFromEnv, userIdOf } from '@/server/auth';
import {
  REPORT_REASONS,
  authorLevel,
  createPost,
  createReply,
  deleteContent,
  getPost,
  isId,
  listPosts,
  markSolved,
  myActivity,
  myQuestions,
  parseListQuery,
  parseNewPost,
  parseNewReply,
  parseTarget,
  reportContent,
  toggleLike,
  type ReportReason,
  type Refusal,
} from '@/server/community';
import { SafetyUnavailable, moderate } from '@/server/community-safety';
import { guard, type AiKind } from '@/server/guard';
import { flushPush } from '@/server/push';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The student forum. Every call needs `Authorization: Bearer <Clerk session token>`; the student is whoever the token proves.
 *
 *   GET  ?path=GCE_AL&topic=all&q=words&before=<iso>   -> { posts, next }     the feed of one course (newest first, 20 a page)
 *   GET  ?post=<id>                                    -> { post, replies }   one discussion
 *   GET  ?mine=all                                     -> { items }           all my questions: [{ id, title, topic, replies, solved, createdAt, latestAt }]
 *   GET  ?mine=1                                       -> { items }           my questions that others replied to: [{ id, title, replies, latestAt }]
 *   POST { action: 'post',   path, topic, title, body, name }                 ask a question      -> { post }
 *   POST { action: 'reply',  post, body, name }                               answer              -> { reply }
 *   POST { action: 'like',   kind, id }                                       like / un-like      -> { liked, likes }
 *   POST { action: 'solve',  post, reply | null }                             the asker picks the answer
 *   POST { action: 'report', kind, id, reason }                               flag it for a look  -> { hidden }
 *   POST { action: 'delete', kind, id }                                       remove your own post or reply
 *
 * Posts and replies pass the safety check (src/server/community-safety.ts) before they are saved: 422 `blocked` says why,
 * 503 `safety_unavailable` means the check could not run, so nothing was posted.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function caller(request: Request, kind: AiKind): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'The community is not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, kind);
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[community] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const REFUSALS: Record<Refusal['error'], { status: number; message: string }> = {
  not_found: { status: 404, message: 'That discussion is no longer there.' },
  forbidden: { status: 403, message: 'Only the person who asked can do that.' },
  own_content: { status: 400, message: 'You cannot report your own post.' },
};

const isRefusal = (r: { ok: boolean }): r is Refusal => !r.ok;

/** The response for a database answer that said `ok: false`. */
const refuse = (r: Refusal): Response => json({ error: r.error, message: REFUSALS[r.error].message }, REFUSALS[r.error].status);

export async function GET(request: Request) {
  const who = await caller(request, 'forum');
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    if (params.get('mine') === 'all') return json({ items: await myQuestions(who.userId) });
    if (params.get('mine') !== null) return json({ items: await myActivity(who.userId) });
    const postId = params.get('post');
    if (postId !== null) {
      if (!isId(postId)) return json({ error: 'bad_request', message: 'That discussion could not be found.' }, 400);
      const result = await getPost(who.userId, postId);
      return isRefusal(result) ? refuse(result) : json({ post: result.post, replies: result.replies });
    }
    const query = parseListQuery(params);
    if ('error' in query) return json({ error: 'bad_request', message: query.error }, 400);
    return json(await listPosts(who.userId, query));
  } catch (error) {
    return failure(error);
  }
}

/** Runs the safety check; resolves to the response to send when the text may not be posted, or null when it may. */
async function checkText(parts: { name: string; title?: string; body: string }): Promise<Response | null> {
  try {
    const blocked = await moderate(parts);
    return blocked ? json({ error: 'blocked', reason: blocked.reason, message: blocked.message }, 422) : null;
  } catch (error) {
    if (error instanceof SafetyUnavailable) {
      return json({ error: 'safety_unavailable', message: 'We could not check your post just now, so it was not posted. Please try again in a moment.' }, 503);
    }
    throw error;
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const action = body.action;
  const writes = action === 'post' || action === 'reply';

  const who = await caller(request, writes ? 'forumWrite' : 'forum');
  if ('response' in who) return who.response;
  const bad = (message: string) => json({ error: 'bad_request', message }, 400);

  try {
    switch (action) {
      case 'post': {
        const post = parseNewPost(body);
        if ('error' in post) return bad(post.error);
        const stopped = await checkText(post);
        if (stopped) return stopped;
        const created = await createPost(who.userId, await authorLevel(who.userId), post);
        return json({ post: created.post }, 201);
      }
      case 'reply': {
        const reply = parseNewReply(body);
        if ('error' in reply) return bad(reply.error);
        const stopped = await checkText(reply);
        if (stopped) return stopped;
        const created = await createReply(who.userId, await authorLevel(who.userId), reply);
        if (isRefusal(created)) return refuse(created);
        // The database has queued a phone alert for whoever asked: send it now, without making the reply wait on it for long.
        await flushPush();
        return json({ reply: created.reply }, 201);
      }
      case 'like': {
        const target = parseTarget(body);
        if ('error' in target) return bad(target.error);
        const result = await toggleLike(who.userId, target);
        return isRefusal(result) ? refuse(result) : json({ liked: result.liked, likes: result.likes });
      }
      case 'solve': {
        if (!isId(body.post) || (body.reply !== null && !isId(body.reply))) return bad('That could not be found.');
        const result = await markSolved(who.userId, body.post, body.reply);
        if (isRefusal(result)) return refuse(result);
        await flushPush();
        return json({ solvedReplyId: result.solvedReplyId });
      }
      case 'report': {
        const target = parseTarget(body);
        if ('error' in target) return bad(target.error);
        const reason = REPORT_REASONS.includes(body.reason as ReportReason) ? (body.reason as ReportReason) : 'other';
        const result = await reportContent(who.userId, target, reason);
        return isRefusal(result) ? refuse(result) : json({ hidden: result.hidden });
      }
      case 'delete': {
        const target = parseTarget(body);
        if ('error' in target) return bad(target.error);
        const result = await deleteContent(who.userId, target);
        return isRefusal(result) ? refuse(result) : json({ ok: true });
      }
      default:
        return bad('Unknown request.');
    }
  } catch (error) {
    return failure(error);
  }
}
