import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { PAPER_ID_RE, parsePath } from '@/server/papers';
import { askSystemPrompt, isAskMode } from '@/server/smartscan-prompt';
import { isReportReason, oneQuestion, paperQuestions, relatedQuestions, reportQuestion, requestScan, scanStatus, searchFilters, searchQuestions, SmartScanError } from '@/server/smartscan';
import { DbError, dbConfigFromEnv } from '@/server/supabase';
import { generateReply, hasKey, pickProvider, TutorServerError, type Turn } from '@/server/tutor-providers';

/**
 * SmartScan: the questions of a past paper (supabase/migrations/0020_smartscan.sql). Every call needs
 * `Authorization: Bearer <Clerk token>` and names the student's path: only that path's published papers are ever used.
 *
 *   GET ?view=status&path&paper                     -> { doc: ScanDoc | null, paper }
 *   GET ?view=questions&path&paper                  -> { doc, paper, meta, questions: ScanQuestion[] }   (Premium rules apply)
 *   GET ?view=question&path&id                      -> { question, paper, meta }
 *   GET ?view=related&path&id                       -> { items: SearchHit[] }
 *   GET ?view=search&path&q&subject&year&section&paper -> SearchResult
 *   POST { action: 'extract', path, paperId }       -> { doc, paper }   starts a scan unless one exists (daily limits)
 *   POST { action: 'ask', path, questionId, mode, step?, message?, answer?, history?, language? } -> { reply }
 *   POST { action: 'report', path, questionId, reason: 'wrong_text' | 'wrong_figure' | 'missing_part' } -> { ok }
 *
 * Ask AI works from the question as stored here, never from text the app sends, so the AI only ever sees the real question.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const badRequest = (message: string) => json({ error: 'bad_request', message }, 400);

async function caller(request: Request, kind: 'smartscan' | 'smartscanAsk'): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'SmartScan is not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, kind);
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof SmartScanError) return json({ error: error.code, message: error.message }, error.status);
  if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
  if (error instanceof DbError) {
    if (error.code === 'rejected') return json({ error: 'not_configured', message: 'SmartScan is not available yet. Please check back soon.' }, 503);
    return json({ error: error.code, message: 'SmartScan could not be reached. Please try again.' }, error.status);
  }
  console.error('[smartscan] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const questionId = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,12}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export async function GET(request: Request) {
  const who = await caller(request, 'smartscan');
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  const path = parsePath(params.get('path'));
  if (!path) return badRequest('Choose your level first.');
  const paper = params.get('paper');
  try {
    switch (params.get('view')) {
      case 'status':
        if (!paper || !PAPER_ID_RE.test(paper)) return badRequest('Choose a paper first.');
        return json(await scanStatus(path, paper));
      case 'questions':
        if (!paper || !PAPER_ID_RE.test(paper)) return badRequest('Choose a paper first.');
        return json(await paperQuestions(who.userId, path, paper));
      case 'question': {
        const id = questionId(params.get('id'));
        if (!id) return badRequest('Choose a question first.');
        return json(await oneQuestion(who.userId, path, id));
      }
      case 'related': {
        const id = questionId(params.get('id'));
        if (!id) return badRequest('Choose a question first.');
        return json({ items: await relatedQuestions(path, id) });
      }
      case 'search': {
        const q = (params.get('q') ?? '').trim();
        if (q.length < 2) return json({ items: [], total: 0, years: [], papers: 0 });
        return json(await searchQuestions(path, q, searchFilters(params)));
      }
      default:
        return badRequest('Unknown view.');
    }
  } catch (error) {
    return failure(error);
  }
}

const MAX_HISTORY = 8;
const MAX_CHARS = 3000;

function history(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return [];
  const turns: Turn[] = [];
  for (const item of raw.slice(-MAX_HISTORY)) {
    const role = (item as any)?.role;
    const content = (item as any)?.content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) turns.push({ role, content: content.trim().slice(0, MAX_CHARS) });
  }
  while (turns.length && turns[0].role !== 'user') turns.shift();
  return turns;
}

export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return badRequest('That request was not valid.');
  }
  const action = body?.action;
  if (action !== 'extract' && action !== 'ask' && action !== 'report') return badRequest('Unknown action.');
  const who = await caller(request, action === 'ask' ? 'smartscanAsk' : 'smartscan');
  if ('response' in who) return who.response;
  const path = parsePath(body?.path);
  if (!path) return badRequest('Choose your level first.');

  if (action === 'extract') {
    if (typeof body?.paperId !== 'string' || !PAPER_ID_RE.test(body.paperId)) return badRequest('Choose a paper first.');
    try {
      return json(await requestScan(who.userId, path, body.paperId));
    } catch (error) {
      return failure(error);
    }
  }

  const id = questionId(body?.questionId);
  if (!id) return badRequest('Choose a question first.');
  if (action === 'report') {
    if (!isReportReason(body?.reason)) return badRequest('Say what is wrong.');
    try {
      await reportQuestion(path, id, body.reason);
      return json({ ok: true });
    } catch (error) {
      return failure(error);
    }
  }
  if (!isAskMode(body?.mode)) return badRequest('Choose what you want help with.');
  const provider = pickProvider();
  if (!hasKey(provider)) return json({ error: 'not_configured', message: 'Professor Ollie is not available right now. Please try again later.' }, 503);
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, MAX_CHARS) : '';
  const answer = typeof body?.answer === 'string' ? body.answer.trim().slice(0, MAX_CHARS) : '';
  if (body.mode === 'ask' && !message) return badRequest('Write your question first.');
  if (body.mode === 'check' && !answer) return badRequest('Write your answer first.');
  const step = Number.isInteger(body?.step) ? Math.min(Math.max(body.step, 1), 3) : 1;
  try {
    const { question, paper, meta } = await oneQuestion(who.userId, path, id);
    const system = askSystemPrompt(question, paper, meta, body.mode, { step, language: body?.language === 'fr' ? 'fr' : 'en' });
    const lead = body.mode === 'ask' ? message : body.mode === 'check' ? `My answer:\n${answer}` : 'Please help me with this question.';
    const turns = body.mode === 'ask' ? [...history(body?.history), { role: 'user' as const, content: lead }] : [{ role: 'user' as const, content: lead }];
    const reply = (await generateReply(provider, system, turns, { maxTokens: body.mode === 'solve' || body.mode === 'similar' ? 1600 : 700 })).trim();
    if (!reply) return json({ error: 'empty', message: 'Ollie had nothing to say. Please try again.' }, 502);
    return json({ reply });
  } catch (error) {
    return failure(error);
  }
}
