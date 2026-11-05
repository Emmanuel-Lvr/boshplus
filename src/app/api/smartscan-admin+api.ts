import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { isAdmin } from '@/server/moderation';
import { PAPER_ID_RE } from '@/server/papers';
import { adminDoc, adminDocs, adminQueue, adminRemove, adminReprocess, adminRetry, adminSave, adminUnscanned, cleanPatch, SmartScanError } from '@/server/smartscan';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The owner's SmartScan review (supabase/migrations/0020_smartscan.sql). Only the people in ADMIN_USER_IDS; everyone
 * else gets 403. Corrections never touch the PDF: they change the extracted question only.
 *
 *   GET ?view=docs                                   -> { items: AdminDoc[] }
 *   GET ?view=doc&id                                 -> AdminDocDetail (pages with signed images, every question)
 *   GET ?view=unscanned&q                            -> { items: ScanPaper[] }   library papers with no scan yet
 *   POST { action: 'save', questionId, patch, check } -> { ok }
 *   POST { action: 'remove', questionId }            -> { ok }
 *   POST { action: 'retry', docId, pages? }          -> { pages }   failed (or listed) pages read again
 *   POST { action: 'reprocess', docId }              -> { ok }      the whole document read again
 *   POST { action: 'queue', paperId }                -> { doc }     scan a library paper (no daily limit)
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const badRequest = (message: string) => json({ error: 'bad_request', message }, 400);

async function owner(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return { response: json({ error: 'not_configured', message: 'SmartScan is not set up on the server yet.' }, 503) };
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, 'forum');
  if (blocked) return { response: blocked };
  return isAdmin(userId) ? { userId } : { response: json({ error: 'forbidden', message: 'Only the owner can do that.' }, 403) };
}

function failure(error: unknown): Response {
  if (error instanceof SmartScanError) return json({ error: error.code, message: error.message }, error.status);
  if (error instanceof DbError) {
    if (error.code === 'rejected') return json({ error: 'not_configured', message: 'SmartScan is not set up yet (run 0020_smartscan.sql).' }, 503);
    return json({ error: error.code, message: error.message }, error.status);
  }
  console.error('[smartscan-admin] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const id = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,12}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export async function GET(request: Request) {
  const who = await owner(request);
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    switch (params.get('view')) {
      case 'docs':
        return json({ items: await adminDocs() });
      case 'doc': {
        const docId = id(params.get('id'));
        if (!docId) return badRequest('Choose a document first.');
        return json(await adminDoc(docId));
      }
      case 'unscanned':
        return json({ items: await adminUnscanned((params.get('q') ?? '').trim().slice(0, 80) || null) });
      default:
        return badRequest('Unknown view.');
    }
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await owner(request);
  if ('response' in who) return who.response;
  let body: any;
  try {
    body = await request.json();
  } catch {
    return badRequest('That request was not valid.');
  }
  try {
    switch (body?.action) {
      case 'save': {
        const questionId = id(body.questionId);
        const patch = cleanPatch(body.patch ?? {});
        if (!questionId || !patch) return badRequest('Check the question: the text cannot be empty and marks are whole numbers.');
        await adminSave(questionId, who.userId, patch, body.check === true);
        return json({ ok: true });
      }
      case 'remove': {
        const questionId = id(body.questionId);
        if (!questionId) return badRequest('Choose a question first.');
        return json({ ok: await adminRemove(questionId, who.userId) });
      }
      case 'retry': {
        const docId = id(body.docId);
        const pages = Array.isArray(body.pages) ? body.pages.filter((p: unknown) => Number.isInteger(p) && (p as number) >= 1 && (p as number) <= 300).slice(0, 300) : null;
        if (!docId) return badRequest('Choose a document first.');
        return json({ pages: await adminRetry(docId, pages && pages.length ? pages : null) });
      }
      case 'reprocess': {
        const docId = id(body.docId);
        if (!docId) return badRequest('Choose a document first.');
        return json({ ok: await adminReprocess(docId) });
      }
      case 'queue':
        if (typeof body.paperId !== 'string' || !PAPER_ID_RE.test(body.paperId)) return badRequest('Choose a paper first.');
        return json({ doc: await adminQueue(body.paperId, who.userId) });
      default:
        return badRequest('Unknown action.');
    }
  } catch (error) {
    return failure(error);
  }
}
