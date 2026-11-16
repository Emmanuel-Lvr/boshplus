import { isAcademicPath } from '@/academic/types';
import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { generateLesson, LessonEngineError } from '@/server/lessons/engine';
import { isAdmin } from '@/server/moderation';
import { dbConfigFromEnv, rpc } from '@/server/supabase';
import { hasKey, pickProvider } from '@/server/tutor-providers';

/**
 * The knowledge store and lesson engine, for the owner only (ADMIN_USER_IDS; everyone else gets 403).
 *
 *   GET                                                         -> { stats, drafts }    store size and lessons waiting for review
 *   POST { action: 'generate', subjectId, topic, path, lang, hint? } -> { id, version, duplicate, quality, lesson }
 *        writes a sourced lesson from the knowledge store, checks it, and keeps it as a draft (every version is kept)
 *   POST { action: 'review', id, status: 'approved' | 'rejected' }  -> { ok }
 *        an approved lesson goes into the app with scripts/knowledge/export-lessons.mjs; a lesson whose quality report has
 *        errors cannot be approved
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function owner(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv()) return { response: json({ error: 'not_configured', message: 'Accounts are not set up on the server yet.' }, 503) };
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  if (!isAdmin(userId)) return { response: json({ error: 'forbidden', message: 'Only the owner can do that.' }, 403) };
  if (!dbConfigFromEnv()) return { response: json({ error: 'not_configured', message: 'The database is not set up on the server.' }, 503) };
  const blocked = await guard(request, 'edu');
  return blocked ? { response: blocked } : { userId };
}

export async function GET(request: Request) {
  const who = await owner(request);
  if ('response' in who) return who.response;
  try {
    const [stats, drafts] = await Promise.all([rpc('kb_stats', {}), rpc('kb_lessons_list', { p_status: 'draft', p_limit: 50 })]);
    return json({ stats, drafts });
  } catch {
    return json({ error: 'server', message: 'The knowledge store could not be read. Has migration 0027 been run?' }, 500);
  }
}

export async function POST(request: Request) {
  const who = await owner(request);
  if ('response' in who) return who.response;
  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    // An empty body has no valid action.
  }

  if (body.action === 'generate') {
    const subjectId = typeof body.subjectId === 'string' ? body.subjectId.slice(0, 80) : '';
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : '';
    const path = body.path;
    if (!subjectId || !topic || !isAcademicPath(path)) return json({ error: 'bad_request', message: 'subjectId, topic and path are required.' }, 400);
    const provider = pickProvider();
    if (!hasKey(provider)) return json({ error: 'not_configured', message: 'The AI is not set up on the server.' }, 503);
    try {
      const lang = body.lang === 'fr' ? 'fr' : 'en';
      const result = await generateLesson({ subjectId, topic, path, lang, hint: typeof body.hint === 'string' ? body.hint.slice(0, 600) : undefined }, provider);
      const stored = await rpc<{ id: number; version: number; duplicate: boolean }>('kb_lesson_put', {
        p_lesson: { subject_id: subjectId, topic, level: result.lesson.level, lang, content: result.lesson, sources: result.sources, quality: result.quality, content_hash: result.hash, created_by: who.userId },
      });
      return json({ ...stored, quality: result.quality, lesson: result.lesson });
    } catch (error) {
      if (error instanceof LessonEngineError) return json({ error: error.code, message: error.message }, error.code === 'no_material' ? 422 : error.code === 'unknown_subject' ? 400 : 502);
      console.error('[knowledge-admin] generate failed', error instanceof Error ? error.message : error);
      return json({ error: 'server', message: 'The lesson could not be written. Please try again.' }, 500);
    }
  }

  if (body.action === 'review' && Number.isInteger(body.id) && (body.status === 'approved' || body.status === 'rejected')) {
    try {
      if (body.status === 'approved') {
        // A lesson with quality errors (missing parts, unsourced or copied text, bad licences) is never approved.
        const drafts = await rpc<{ id: number; quality: { ok?: boolean } }[]>('kb_lessons_list', { p_status: 'draft', p_limit: 200 });
        const lesson = drafts.find((l) => l.id === body.id);
        if (!lesson) return json({ error: 'not_found', message: 'No draft with that id.' }, 404);
        if (lesson.quality?.ok !== true) return json({ error: 'quality', message: 'This lesson failed its quality checks; fix or regenerate it first.' }, 409);
      }
      const ok = await rpc<boolean>('kb_lesson_review', { p_id: body.id, p_status: body.status, p_by: who.userId });
      return ok ? json({ ok: true }) : json({ error: 'not_found', message: 'No lesson with that id.' }, 404);
    } catch {
      return json({ error: 'server', message: 'The review could not be saved.' }, 500);
    }
  }

  return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
}
