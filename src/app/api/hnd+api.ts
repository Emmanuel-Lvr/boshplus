import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import {
  facets,
  getPaper,
  HndPdfError,
  ID_RE,
  parseFilters,
  parseLimit,
  parsePdfRequest,
  pdfConfigFromEnv,
  requestPdf,
  searchPapers,
  searchQuestions,
} from '@/server/hnd';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * HND past questions from real, reviewed papers (services/hnd-bank). Every call needs `Authorization: Bearer <Clerk token>`.
 *
 *   GET ?view=facets                                  -> { specialties, subjects, years, sessions }  (for the filter chips)
 *   GET ?view=papers&specialty&subject&year&yearFrom&yearTo&session&paperNumber&limit&cursor
 *                                                     -> { items: PaperSummary[], next: cursor | null }
 *   GET ?view=questions&<same filters>&examId&q&limit&cursor
 *                                                     -> { items: HndQuestion[] (each with its paper), next }
 *   GET ?view=paper&id=<exam id>                      -> { paper, questions }
 *   POST { kind: 'original', examId }                 -> { url, expiresAt, pages, filename, cached }
 *   POST { kind: 'compilation' | 'selection', questionIds: string[] (max 100), title? }
 *
 * PDFs are Premium unless HND_PDF_REQUIRES_PREMIUM=false; Premium is checked here from the database, never taken from the app.
 * The link is a signed, time-limited Supabase Storage URL made by the PDF service.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function caller(request: Request, kind: 'hnd' | 'hndPdf'): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'HND past papers are not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, kind);
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof HndPdfError) return json({ error: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) }, error.status);
  if (error instanceof DbError) {
    // The shared database message talks about saving; these calls only read. Every input is checked before it is sent, so
    // a refusal means the bank is not set up there yet (supabase/migrations/0008_hnd_bank.sql not run).
    if (error.code === 'rejected') return json({ error: 'not_configured', message: 'HND past papers are not available yet. Please check back soon.' }, 503);
    return json({ error: error.code, message: 'HND past papers could not be loaded. Please try again.' }, error.status);
  }
  console.error('[hnd] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const who = await caller(request, 'hnd');
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    switch (params.get('view')) {
      case 'facets':
        return json(await facets());
      case 'papers':
        return json(await searchPapers(parseFilters(params), parseLimit(params.get('limit')), params.get('cursor')));
      case 'questions':
        return json(await searchQuestions(parseFilters(params), parseLimit(params.get('limit')), params.get('cursor')));
      case 'paper': {
        const id = params.get('id');
        if (!id || !ID_RE.test(id)) return json({ error: 'bad_request', message: 'Choose a paper first.' }, 400);
        const paper = await getPaper(id);
        return paper ? json(paper) : json({ error: 'not_found', message: 'That paper is not available.' }, 404);
      }
      default:
        return json({ error: 'bad_request', message: 'Unknown view.' }, 400);
    }
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await caller(request, 'hndPdf');
  if ('response' in who) return who.response;
  const service = pdfConfigFromEnv();
  if (!service) return json({ error: 'not_configured', message: 'PDF downloads are not set up on the server yet.' }, 503);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'That request was not valid.' }, 400);
  }
  const parsed = parsePdfRequest(body);
  if ('error' in parsed) return json({ error: 'bad_request', message: parsed.error }, 400);
  try {
    return json(await requestPdf(who.userId, parsed, service));
  } catch (error) {
    return failure(error);
  }
}
