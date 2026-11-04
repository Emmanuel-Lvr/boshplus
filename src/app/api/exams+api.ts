import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { examsDb, isAttemptId, isClientId, MAX_MINUTES, parseAnswers, parseMode, parsePaper, parseQuestions, type ExamRefusal } from '@/server/exams';
import { guard } from '@/server/guard';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * The Exam Centre's attempts. Every call needs `Authorization: Bearer <Clerk session token>`. The database keeps the time
 * and marks the answers (supabase/migrations/0017_exam_attempts.sql); the app only sends answers and reads results.
 *
 *   GET  ?view=attempt&id=<attempt id>     the attempt as it stands (handed in for the student if its time ran out)
 *   GET  ?view=history                     handed-in attempts, newest first
 *   POST { action: 'start', paper, questions, mode, clientId, minutes? }   -> attempt (the same one again for the same clientId)
 *   POST { action: 'save', attempt, answers }                              -> attempt (+ saved)
 *   POST { action: 'submit', attempt, answers }                            -> attempt with its result
 *
 * Refusals come back as { error: <code>, message } with a status.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const STATUS: Record<ExamRefusal, number> = { bad_request: 400, not_found: 404, paper_changed: 409 };
const MESSAGES: Record<ExamRefusal, string> = {
  bad_request: 'That did not work. Please try again.',
  not_found: 'That exam could not be found.',
  paper_changed: 'This paper has changed since it was first sat. Start it again from Exams.',
};
const refuse = (r: ExamRefusal) => json({ error: r, message: MESSAGES[r] }, STATUS[r]);
const bad = (message: string) => json({ error: 'bad_request', message }, 400);

async function caller(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'Exams are not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, 'exam');
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[exams] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    switch (params.get('view')) {
      case 'attempt': {
        const id = params.get('id');
        if (!isAttemptId(id)) return refuse('not_found');
        const r = await examsDb.attempt(who.userId, id);
        return 'refusal' in r ? refuse(r.refusal) : json(r.attempt);
      }
      case 'history':
        return json({ items: await examsDb.history(who.userId) });
      default:
        return bad('Unknown request.');
    }
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  let body: any;
  try {
    body = await request.json();
  } catch {
    return bad('Unknown request.');
  }
  try {
    if (body?.action === 'start') {
      const paper = parsePaper(body.paper);
      const questions = parseQuestions(body.questions);
      const mode = parseMode(body.mode);
      if (!paper || !questions || !mode || !isClientId(body.clientId)) return bad('That paper could not be started.');
      const minutes = mode === 'exam' ? (Number.isInteger(body.minutes) && body.minutes >= 1 && body.minutes <= MAX_MINUTES ? body.minutes : null) : null;
      if (mode === 'exam' && minutes === null) return bad('Choose how long the exam lasts.');
      const r = await examsDb.start(who.userId, paper, questions, mode, body.clientId, minutes);
      return 'refusal' in r ? refuse(r.refusal) : json(r.attempt);
    }
    if (body?.action === 'save' || body?.action === 'submit') {
      if (!isAttemptId(body.attempt)) return refuse('not_found');
      const answers = parseAnswers(body.answers);
      if (!answers) return bad('Those answers could not be saved.');
      const r = body.action === 'save' ? await examsDb.save(who.userId, body.attempt, answers) : await examsDb.submit(who.userId, body.attempt, answers);
      return 'refusal' in r ? refuse(r.refusal) : json(r.attempt);
    }
    return bad('Unknown request.');
  } catch (error) {
    return failure(error);
  }
}
