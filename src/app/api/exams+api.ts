import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { entitlementOf } from '@/server/entitlement';
import { blueprintFor, COUNTS, DAILY, KINDS, MAX_TOPICS, PROMPT_VERSION, subjectsFor, topicsOf, writeBatch, writerDb, type PaperKind, type WriterRefusal } from '@/server/exam-writer';
import { examsDb, isAttemptId, isClientId, isStoredRef, MAX_MINUTES, parseAnswers, parseMode, parsePaper, parseQuestions, type ExamRefusal } from '@/server/exams';
import { guard } from '@/server/guard';
import { isAdmin } from '@/server/moderation';
import { parseReport, REPORT_REASONS, REPORT_SOURCES, reportsDb } from '@/server/reports';
import { DbError, dbConfigFromEnv } from '@/server/supabase';
import { hasKey, pickProvider } from '@/server/tutor-providers';
import { parseProfile } from '@/server/tutor-prompt';

/**
 * The Exam Centre. Every call needs `Authorization: Bearer <Clerk session token>`. The database keeps the time and marks the
 * answers (supabase/migrations/0017_exam_attempts.sql), and keeps the papers Professor Ollie writes (0018_exam_writer.sql).
 *
 *   GET  ?view=attempt&id=<attempt id>     the attempt as it stands (handed in for the student if its time ran out)
 *   GET  ?view=history                     handed-in attempts, newest first
 *   GET  ?view=job&id=<job id>             a paper being written: how far it has got
 *   GET  ?view=paper&ref=<job-...>         a paper the server wrote, whole, to keep on the phone
 *   POST { action: 'start', paper, questions?, mode, clientId, minutes? }   -> attempt (the same one again for the same clientId);
 *                                                                           a paper the server wrote needs no questions
 *   POST { action: 'save', attempt, answers }                              -> attempt (+ saved)
 *   POST { action: 'submit', attempt, answers }                            -> attempt with its result
 *   POST { action: 'create', clientId, profile, subjectId, kind, topics?, count, minutes, language }   -> job
 *   POST { action: 'write', job, profile }                                 -> job, one batch further (the paper when done)
 *   POST { action: 'cancel', job }                                         -> job
 *   POST { action: 'report', source, ref, reason, note?, title? }          -> { ok, already }   "Report a problem"
 *   GET  ?view=reports                                                     the owner only: open reports
 *   POST { action: 'resolve', source, ref, reason }                        the owner only: mark them done
 *
 * Refusals come back as { error: <code>, message } with a status.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

type Refusal = ExamRefusal | WriterRefusal | 'premium_required' | 'not_configured' | 'slow_down' | 'forbidden';
const STATUS: Record<Refusal, number> = { bad_request: 400, not_found: 404, paper_changed: 409, quota: 429, premium_required: 402, not_configured: 503, slow_down: 429, forbidden: 403 };
const MESSAGES: Record<Refusal, string> = {
  bad_request: 'That did not work. Please try again.',
  not_found: 'That exam could not be found.',
  paper_changed: 'This paper has changed since it was first sat. Start it again from Exams.',
  quota: 'That is all the papers Ollie can write for you today. Try again tomorrow.',
  premium_required: 'Your first paper in each subject is free. More papers come with Premium.',
  not_configured: 'Ollie cannot write papers right now. Please try again later.',
  slow_down: 'Thank you! That is enough reports for today.',
  forbidden: 'Only the owner can do that.',
};
const refuse = (r: Refusal) => json({ error: r, message: MESSAGES[r] }, STATUS[r]);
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
      case 'job': {
        const id = params.get('id');
        if (!isAttemptId(id)) return refuse('not_found');
        const r = await writerDb.job(who.userId, id);
        return 'refusal' in r ? refuse(r.refusal) : json(r.ok);
      }
      case 'paper': {
        const ref = params.get('ref');
        if (!isStoredRef(ref)) return refuse('not_found');
        const r = await writerDb.paper(who.userId, ref);
        return 'refusal' in r ? refuse(r.refusal) : json(r.ok);
      }
      case 'reports':
        if (!isAdmin(who.userId)) return refuse('forbidden');
        return json({ items: await reportsDb.open() });
      default:
        return bad('Unknown request.');
    }
  } catch (error) {
    return failure(error);
  }
}

/** The owner can pause paper writing without a new build (EXAM_WRITER=off on the server), for example to hold AI costs. */
const writerPaused = () => (process.env.EXAM_WRITER ?? '').trim().toLowerCase() === 'off';

async function create(request: Request, userId: string, body: any): Promise<Response> {
  const profile = parseProfile(body.profile);
  const subject = profile ? subjectsFor(profile).find((s) => s.subjectId === body.subjectId) : undefined;
  const kind = KINDS.includes(body.kind) ? (body.kind as PaperKind) : null;
  const count = COUNTS.includes(body.count) ? (body.count as number) : null;
  const minutes = Number.isInteger(body.minutes) && body.minutes >= 5 && body.minutes <= 180 ? (body.minutes as number) : null;
  if (!profile || !subject || !kind || !count || !minutes || !isClientId(body.clientId)) return bad('That paper could not be planned.');
  const topics = topicsOf(profile, subject.group);
  const chosen = Array.isArray(body.topics) ? body.topics.filter((t: unknown): t is string => typeof t === 'string' && topics.some((x) => x.id === t)).slice(0, MAX_TOPICS) : [];
  if (kind === 'topics' && chosen.length === 0) return bad('Choose at least one topic.');
  if (writerPaused() || !hasKey(pickProvider())) return refuse('not_configured');

  const premium = (await entitlementOf(userId)).premium;
  const before = await writerDb.papersFor(userId, subject.subjectId);
  if (!premium && before >= 1) return refuse('premium_required');
  const job = {
    path: profile.path,
    subjectId: subject.subjectId,
    subject: subject.name,
    kind,
    language: body.language === 'fr' ? 'fr' : 'en',
    questionCount: count,
    durationMin: minutes,
    blueprint: blueprintFor(topics, subject.name, kind, chosen, count),
    // The first paper in a subject stays open to the student after Premium ends; later ones need Premium.
    free: before === 0,
    model: { provider: pickProvider(), prompt: PROMPT_VERSION },
  };
  const r = await writerDb.create(userId, job, body.clientId, premium ? DAILY.premium : DAILY.free);
  return 'refusal' in r ? refuse(r.refusal) : json(r.ok);
}

/** Writes the next batch of a job (or finishes it when every batch is in). One batch per call keeps each call short. */
async function write(request: Request, userId: string, body: any): Promise<Response> {
  if (!isAttemptId(body.job)) return refuse('not_found');
  const profile = parseProfile(body.profile);
  if (!profile) return bad('Missing academic profile.');
  const claim = await writerDb.claim(userId, body.job);
  if ('refusal' in claim) return refuse(claim.refusal);
  const c = claim.ok;
  if (c.status !== 'writing') return json(c);
  if (c.batch === null || c.batch === undefined) {
    if (c.done < c.batches) return json(c);
    const done = await writerDb.finish(userId, body.job);
    return 'refusal' in done ? refuse(done.refusal) : json(done.ok);
  }
  const provider = pickProvider();
  if (writerPaused() || !hasKey(provider)) return refuse('not_configured');
  const blocked = await guard(request, 'examWrite');
  if (blocked) return blocked;
  const began = Date.now();
  const written = await writeBatch(profile, c.subjectId, { topic: c.topic ?? c.subject, hint: c.hint ?? undefined, count: c.count ?? 5 }, c.language === 'fr' ? 'fr' : 'en', provider);
  // One line per batch, for watching quality and cost: the job, never the student.
  console.info(`[exams] batch job=${body.job} batch=${c.batch} kept=${written.questions.length}/${c.count ?? 5} dropped=${written.dropped} replaced=${written.replaced} ms=${Date.now() - began} provider=${provider}`);
  const put = await writerDb.put(userId, body.job, c.batch, written, { provider, prompt: PROMPT_VERSION });
  if ('refusal' in put) return refuse(put.refusal);
  if (put.ok.done < put.ok.batches) return json(put.ok);
  const done = await writerDb.finish(userId, body.job);
  if (!('refusal' in done) && done.ok.status === 'failed') console.warn(`[exams] paper failed job=${body.job} error=${done.ok.error} written=${done.ok.written}/${done.ok.questionCount}`);
  return 'refusal' in done ? refuse(done.refusal) : json(done.ok);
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
      const mode = parseMode(body.mode);
      const minutes = mode === 'exam' ? (Number.isInteger(body.minutes) && body.minutes >= 1 && body.minutes <= MAX_MINUTES ? body.minutes : null) : null;
      if (!mode || !isClientId(body.clientId)) return bad('That paper could not be started.');
      if (mode === 'exam' && minutes === null) return bad('Choose how long the exam lasts.');
      if (isStoredRef(body.paper?.ref) && (body.questions === undefined || body.questions === null)) {
        const r = await examsDb.startStored(who.userId, body.paper.ref, mode, body.clientId, minutes);
        return 'refusal' in r ? refuse(r.refusal) : json(r.attempt);
      }
      const paper = parsePaper(body.paper);
      const questions = parseQuestions(body.questions);
      if (!paper || !questions) return bad('That paper could not be started.');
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
    if (body?.action === 'report') {
      const r = parseReport(body);
      if (!r) return bad('Choose what is wrong.');
      const sent = await reportsDb.send(who.userId, r);
      return 'error' in sent ? refuse(sent.error) : json(sent);
    }
    if (body?.action === 'resolve') {
      if (!isAdmin(who.userId)) return refuse('forbidden');
      if (!REPORT_SOURCES.includes(body.source) || !REPORT_REASONS.includes(body.reason) || typeof body.ref !== 'string') return bad('Unknown report.');
      return json({ resolved: await reportsDb.resolve(body.source, body.ref.slice(0, 200), body.reason) });
    }
    if (body?.action === 'create') return await create(request, who.userId, body);
    if (body?.action === 'write') return await write(request, who.userId, body);
    if (body?.action === 'cancel') {
      if (!isAttemptId(body.job)) return refuse('not_found');
      const r = await writerDb.cancel(who.userId, body.job);
      return 'refusal' in r ? refuse(r.refusal) : json(r.ok);
    }
    return bad('Unknown request.');
  } catch (error) {
    return failure(error);
  }
}
