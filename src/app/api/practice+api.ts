import { guard } from '@/server/guard';
import { generatePractice } from '@/server/practice';
import { topicsFor } from '@/server/practice-topics';
import { parseScope, resolveScope } from '@/server/question-context';
import { hasKey, pickProvider, TutorServerError } from '@/server/tutor-providers';
import { parseProfile, type TutorProfileInput } from '@/server/tutor-prompt';

/**
 * POST /api/practice
 *   { kind: 'topics', profile }                                                     -> { groups }
 *   { kind: 'generate', profile, subject?, topic, hint?, language?, count? }         -> { questions }
 *   { kind: 'bank', profile, scope, language?, count?, avoid? }                     -> { questions }
 *
 * A "bank" is a batch of questions about one lesson, one syllabus topic or a mix of topics, written for the student's own
 * path and subjects. The app sends only a scope (ids), and the server looks the lesson text or topic up itself, so what the
 * writer is told to base the questions on never comes from the client. The app keeps what comes back and asks from it.
 *
 * Server only: the AI key never reaches the app. The topics come from the student's own programme (the profile),
 * and a generated set is checked by a second solve before it is returned (see src/server/practice.ts).
 */

const json = (body: unknown, status = 200) => Response.json(body, { status });

async function bank(request: Request, body: { language?: unknown; count?: unknown; scope?: unknown; avoid?: unknown }, profile: NonNullable<ReturnType<typeof parseProfile>>) {
  const scope = parseScope(body.scope);
  const context = scope ? resolveScope(profile, scope) : null;
  if (!scope || !context) return json({ error: 'bad_request', message: 'That is not part of your course.' }, 400);

  const provider = pickProvider();
  if (!hasKey(provider)) {
    console.warn('[practice] no AI key configured');
    return json({ error: 'not_configured', message: 'Practice questions are not available right now. Please try again later.' }, 503);
  }
  const blocked = await guard(request, 'bank');
  if (blocked) return blocked;

  const count = typeof body.count === 'number' ? Math.min(10, Math.max(4, Math.round(body.count))) : 8;
  const avoid = Array.isArray(body.avoid) ? body.avoid.filter((a): a is string => typeof a === 'string').slice(0, 30) : [];
  try {
    const questions = await generatePractice({ profile, subjectId: context.subjectId, topic: context.topic, hint: context.hint, material: context.material, spread: context.spread, avoid, language: body.language === 'fr' ? 'fr' : 'en', count }, provider);
    return json({ questions });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[practice] bank unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}

export async function POST(request: Request) {
  let body: { kind?: unknown; profile?: TutorProfileInput; subject?: unknown; topic?: unknown; hint?: unknown; language?: unknown; count?: unknown; scope?: unknown; avoid?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const profile = parseProfile(body.profile);
  if (!profile) return json({ error: 'bad_request', message: 'Missing academic profile.' }, 400);

  if (body.kind === 'topics') return json({ groups: topicsFor(profile) });
  if (body.kind === 'bank') return bank(request, body, profile);
  if (body.kind !== 'generate') return json({ error: 'bad_request', message: 'Unknown request.' }, 400);

  const provider = pickProvider();
  if (!hasKey(provider)) {
    console.warn('[practice] no AI key configured');
    return json({ error: 'not_configured', message: 'Practice questions are not available right now. Please try again later.' }, 503);
  }
  const blocked = await guard(request, 'practice');
  if (blocked) return blocked;

  const topic = typeof body.topic === 'string' ? body.topic.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  if (topic.length < 2) return json({ error: 'bad_request', message: 'Choose or type a topic first.' }, 400);
  const subject = typeof body.subject === 'string' ? body.subject : undefined;
  const isGce = profile.path === 'GCE_OL' || profile.path === 'GCE_AL';
  if (isGce && (!subject || !profile.subjects.includes(subject))) return json({ error: 'bad_request', message: 'Choose one of your subjects.' }, 400);
  const count = typeof body.count === 'number' ? Math.min(8, Math.max(3, Math.round(body.count))) : 5;

  try {
    const questions = await generatePractice(
      {
        profile,
        subjectId: subject,
        topic,
        hint: typeof body.hint === 'string' ? body.hint.slice(0, 400) : undefined,
        language: body.language === 'fr' ? 'fr' : 'en',
        count,
      },
      provider,
    );
    return json({ questions });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[practice] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
