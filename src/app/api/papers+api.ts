import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { checkPapers, downloadLink, libraryFacets, PAPER_ID_RE, PaperError, parseLibraryFilters, parseLimit, parsePath, searchLibrary } from '@/server/papers';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The past-paper PDF library (supabase/migrations/0014_past_papers.sql). Every call needs `Authorization: Bearer <Clerk token>`,
 * and names the student's academic path: only that path's published papers are ever returned.
 *
 *   GET ?view=facets&path                                     -> { total, subjects, years, kinds, languages }
 *   GET ?view=papers&path&subject&specialty&year&yearFrom&yearTo&session&paperNumber&kind&language&access&q&limit&cursor
 *                                                             -> { items: LibraryPaper[] (20 by default, 50 at most), next }
 *   GET ?view=check&path&ids=pp_a,pp_b                        -> { items: { id, status: 'published' | 'gone', version?, md5? }[] }
 *   POST { path, paperId }                                    -> { url, expiresAt, paper }
 *
 * The POST answers with a signed link to the private bucket that works for a few minutes (PAPERS_LINK_SECONDS). A Premium
 * paper needs Premium, checked here from our database (402 premium_required otherwise).
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function caller(request: Request, kind: 'papers' | 'paperDownload'): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'The past-paper library is not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, kind);
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof PaperError) return json({ error: error.code, message: error.message }, error.status);
  if (error instanceof DbError) {
    // Every input is checked before it is sent, so a refusal means 0014 has not been run on this database yet.
    if (error.code === 'rejected') return json({ error: 'not_configured', message: 'The past-paper library is not available yet. Please check back soon.' }, 503);
    return json({ error: error.code, message: 'The library could not be loaded. Please try again.' }, error.status);
  }
  console.error('[papers] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const badRequest = (message: string) => json({ error: 'bad_request', message }, 400);

export async function GET(request: Request) {
  const who = await caller(request, 'papers');
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  const path = parsePath(params.get('path'));
  if (!path) return badRequest('Choose your level first.');
  try {
    switch (params.get('view')) {
      case 'facets':
        return json(await libraryFacets(path));
      case 'papers':
        return json(await searchLibrary(path, parseLibraryFilters(params), parseLimit(params.get('limit')), params.get('cursor')));
      case 'check': {
        const ids = (params.get('ids') ?? '').split(',').filter(Boolean);
        if (ids.length > 500) return badRequest('Too many papers at once.');
        return json({ items: await checkPapers(path, ids) });
      }
      default:
        return badRequest('Unknown view.');
    }
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await caller(request, 'paperDownload');
  if ('response' in who) return who.response;
  let body: any;
  try {
    body = await request.json();
  } catch {
    return badRequest('That request was not valid.');
  }
  const path = parsePath(body?.path);
  if (!path) return badRequest('Choose your level first.');
  if (typeof body?.paperId !== 'string' || !PAPER_ID_RE.test(body.paperId)) return badRequest('Choose a paper first.');
  try {
    return json(await downloadLink(who.userId, path, body.paperId));
  } catch (error) {
    return failure(error);
  }
}
