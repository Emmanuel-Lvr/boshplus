import { timingSafeEqual } from 'node:crypto';

import { isAcademicPath } from '@/academic/types';
import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { DocumentError, saveOwnerDocument, type Permission } from '@/server/knowledge/documents';
import { generateLesson, LessonEngineError } from '@/server/lessons/engine';
import { planSubject, PlanError } from '@/server/lessons/plan';
import { isAdmin } from '@/server/moderation';
import { lessonRows } from '@/server/lessons/rows';
import type { LessonRow } from '@/server/lessons/publish';
import { dbConfigFromEnv, rpc } from '@/server/supabase';
import { hasKey, pickProvider } from '@/server/tutor-providers';

/**
 * The knowledge store and lesson engine, for the owner only (ADMIN_USER_IDS; everyone else gets 403). The owner's tools
 * (scripts/knowledge/lessons.mjs) can also send the header `x-kb-admin-token` with the server's KB_ADMIN_TOKEN (at least
 * 32 characters; unset, this way in is closed).
 *
 *   GET                                                         -> { stats, drafts, live }  store size, lessons waiting for review, live lessons
 *   POST { action: 'plan', subjectId, path, split? }            -> { plan }
 *        the lessons a GCE subject's syllabus needs, in order, grouped by syllabus topic, marked when the app already has them
 *   POST { action: 'generate', subjectId, topic, path, lang, hint?, unit?, order?, live? } -> { id, version, duplicate, quality, lesson, fetched? }
 *        writes a sourced lesson, checks it, and keeps it as a draft (every version is kept). When the knowledge store has
 *        too little on the topic, it is first looked up in Wikipedia, Simple English Wikipedia, Wikibooks, Wikidata and
 *        Commons and saved (`fetched` says what was added); `live: false` turns that off
 *   POST { action: 'review', id, status: 'approved' | 'rejected' }  -> { ok }   (rejecting a live lesson withdraws it from students)
 *   POST { action: 'documents' }                                 -> { documents }   the owner's uploaded documents
 *   POST { action: 'document', title, author?, subjects, lang, permission, text? | file: { base64, mime } } -> { id, passages }
 *        reads a PDF (Gemini) or text, and stores it as a source for lessons and Ollie, credited as the owner chose
 *   POST { action: 'document-delete', id }                       -> { ok }
 *        an approved lesson goes into the app with scripts/knowledge/export-lessons.mjs; a lesson whose quality report has
 *        errors cannot be approved
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** The owner's tool key, compared in constant time. Too short or unset: never accepted. */
export function ownerToken(request: Request, expected = process.env.KB_ADMIN_TOKEN?.trim()): boolean {
  const sent = request.headers.get('x-kb-admin-token')?.trim();
  if (!expected || expected.length < 32 || !sent) return false;
  const a = new TextEncoder().encode(sent);
  const b = new TextEncoder().encode(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function owner(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (ownerToken(request)) {
    if (!dbConfigFromEnv()) return { response: json({ error: 'not_configured', message: 'The database is not set up on the server.' }, 503) };
    const blocked = await guard(request, 'edu');
    return blocked ? { response: blocked } : { userId: 'owner-tool' };
  }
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
    const [stats, drafts, approved] = await Promise.all([
      rpc('kb_stats', {}),
      rpc('kb_lessons_list', { p_status: 'draft', p_limit: 50 }),
      // Every live lesson, a page at a time, so the studio can withdraw any of them, not only the newest 200.
      lessonRows('approved'),
    ]);
    // Live lessons without their text: the studio only lists them (to withdraw one).
    const live = approved.map((l) => ({ id: l.id, subjectId: l.subjectId, topic: l.topic, lang: l.lang, version: l.version, title: (l.content as { title?: string } | undefined)?.title ?? l.topic }));
    return json({ stats, drafts, live });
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

  if (body.action === 'plan') {
    const subjectId = typeof body.subjectId === 'string' ? body.subjectId.slice(0, 80) : '';
    if (!subjectId || !isAcademicPath(body.path)) return json({ error: 'bad_request', message: 'subjectId and path are required.' }, 400);
    const provider = pickProvider();
    try {
      const plan = await planSubject(subjectId, body.path, body.split !== false && hasKey(provider) ? provider : null);
      return json({ plan });
    } catch (error) {
      if (error instanceof PlanError) return json({ error: 'bad_request', message: error.message }, 400);
      return json({ error: 'server', message: 'The plan could not be made.' }, 500);
    }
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
      const result = await generateLesson(
        {
          subjectId,
          topic,
          path,
          lang,
          hint: typeof body.hint === 'string' ? body.hint.slice(0, 600) : undefined,
          unit: typeof body.unit === 'string' ? body.unit.trim().slice(0, 120) : undefined,
          order: Number.isInteger(body.order) && (body.order as number) > 0 && (body.order as number) < 1000 ? (body.order as number) : undefined,
          live: body.live !== false,
        },
        provider,
      );
      const stored = await rpc<{ id: number; version: number; duplicate: boolean }>('kb_lesson_put', {
        p_lesson: { subject_id: subjectId, topic, level: result.lesson.level, lang, content: result.lesson, sources: result.sources, quality: result.quality, content_hash: result.hash, created_by: who.userId },
      });
      return json({ ...stored, quality: result.quality, lesson: result.lesson, ...(result.fetched ? { fetched: result.fetched } : {}) });
    } catch (error) {
      if (error instanceof LessonEngineError) return json({ error: error.code, message: error.message }, error.code === 'no_material' ? 422 : error.code === 'unknown_subject' ? 400 : 502);
      console.error('[knowledge-admin] generate failed', error instanceof Error ? error.message : error);
      return json({ error: 'server', message: 'The lesson could not be written. Please try again.' }, 500);
    }
  }

  if (body.action === 'documents') {
    try {
      return json({ documents: await rpc('kb_owner_documents', {}) });
    } catch {
      return json({ error: 'server', message: 'Your documents could not be listed. Has migration 0028 been run?' }, 500);
    }
  }

  if (body.action === 'document') {
    const config = dbConfigFromEnv();
    if (!config) return json({ error: 'not_configured', message: 'The database is not set up on the server.' }, 503);
    const file = body.file && typeof body.file === 'object' ? (body.file as { base64?: unknown; mime?: unknown }) : undefined;
    try {
      const saved = await saveOwnerDocument(
        {
          title: typeof body.title === 'string' ? body.title : '',
          author: typeof body.author === 'string' ? body.author : undefined,
          subjects: Array.isArray(body.subjects) ? (body.subjects as unknown[]).filter((x): x is string => typeof x === 'string') : [],
          lang: body.lang === 'fr' ? 'fr' : 'en',
          permission: (typeof body.permission === 'string' ? body.permission : '') as Permission,
          text: typeof body.text === 'string' ? body.text : undefined,
          file: file && typeof file.base64 === 'string' && typeof file.mime === 'string' ? { base64: file.base64, mime: file.mime } : undefined,
        },
        config,
      );
      return json(saved);
    } catch (error) {
      if (error instanceof DocumentError) return json({ error: error.code, message: error.message }, error.code === 'busy' ? 429 : error.code === 'not_configured' ? 503 : error.code === 'too_large' ? 413 : 400);
      console.error('[knowledge-admin] document failed', error instanceof Error ? error.message : error);
      return json({ error: 'server', message: 'The document could not be saved. Has migration 0028 been run?' }, 500);
    }
  }

  if (body.action === 'document-delete' && Number.isInteger(body.id)) {
    try {
      const ok = await rpc<boolean>('kb_owner_document_delete', { p_id: body.id });
      return ok ? json({ ok: true }) : json({ error: 'not_found', message: 'No document with that id.' }, 404);
    } catch {
      return json({ error: 'server', message: 'The document could not be deleted.' }, 500);
    }
  }

  if (body.action === 'review' && Number.isInteger(body.id) && (body.status === 'approved' || body.status === 'rejected')) {
    try {
      if (body.status === 'approved') {
        // A lesson with quality errors (missing parts, unsourced or copied text, bad licences) is never approved.
        // Any draft can be approved, however many are waiting: all of them are read, a page at a time.
        const drafts = (await lessonRows('draft')) as (LessonRow & { quality?: { ok?: boolean } })[];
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
