import { parseLesson } from '@/lib/tutor-blocks';
import { splitFollowUps } from '@/server/followups';
import { guard } from '@/server/guard';
import { sourcesFooter } from '@/server/knowledge/context';
import { parseProgress, tutorKnowledge, type TutorKnowledge } from '@/server/knowledge/tutor-context';
import { hasSyllabus, parseProfile, systemPromptFor, type TutorProfileInput } from '@/server/tutor-prompt';
import { generateReply, hasKey, keyName, pickProvider, streamReply, TutorServerError, type Turn } from '@/server/tutor-providers';

/**
 * POST /api/tutor  { profile, messages: [{ role, content }], language?, mode?, focus?, math?, level?, stream?, lessonId?, progress? }
 *   -> { reply, followUps }
 *   lessonId: the BoshPlus lesson the student opened Ollie from (its notes are given to Ollie first).
 *   progress: { weak: [{ label, subjectId?, wrong }], lessonsDone }, topic names and counts only, used for this answer and
 *             never stored.
 *   Before answering, the knowledge service finds passages for the question (the app's lessons and the downloaded
 *   Wikipedia/Wikidata store); Ollie cites them as [n] and the answer ends with a "Sources" list of the ones it used.
 *   with `stream: true`, newline-delimited JSON as the answer is written:
 *     {"type":"status","status":"reading"|"syllabus"|"writing"}   what is really happening (syllabus only when it is in the prompt)
 *     {"type":"text","text":"..."}                               the next piece of the answer
 *     {"type":"done","reply":"...","followUps":[...]}            the whole answer, follow-ups taken off
 *     {"type":"error","error":"...","message":"..."}             it failed (what was already sent stays with the student)
 *   with `blocks: true` as well (the app can draw lesson blocks, src/lib/tutor-blocks.ts), Ollie may also send:
 *     {"type":"plan","items":[{"kind":"diagram","label":"The set-up"}]}   the lesson's outline, before it is written
 *     {"type":"block","block":{"id":"b1","kind":"quiz",...}}              a checked block; the text carries [[ollie:b1]] where it sits
 *     and `done` carries `blocks` too. Requests without `blocks` get exactly the plain answer, as before.
 *   Closing the connection (Stop) stops the model.
 * POST /api/tutor  { profile, cardFrom: { question, answer } }  ->  { card: { kind, front, back, topic } }
 *   one revision card made from an answer, for "Save card".
 *
 * Runs on the server only: the AI key never reaches the app bundle. The system prompt is built here from a
 * validated academic profile, so the app cannot choose its own instructions. The provider (Gemini or Claude)
 * is picked from the environment: see `pickProvider` and `.env.example`.
 */

const MAX_TURNS = 20;
const MAX_CHARS = 4000;
/** Keeps only well-formed turns, starting and ending with the student, within size limits. */
function cleanTurns(input: unknown): Turn[] {
  if (!Array.isArray(input)) return [];
  const turns: Turn[] = [];
  for (const item of input) {
    const t = item as { role?: unknown; content?: unknown };
    if ((t.role !== 'user' && t.role !== 'assistant') || typeof t.content !== 'string') continue;
    const content = t.content.trim().slice(0, MAX_CHARS);
    if (content) turns.push({ role: t.role, content });
  }
  const recent = turns.slice(-MAX_TURNS);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  return recent;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function POST(request: Request) {
  const provider = pickProvider();
  if (!hasKey(provider)) {
    // The variable name helps while developing; students only ever see the plain message.
    const detail = process.env.NODE_ENV === 'production' ? '' : ` (the server has no ${keyName(provider)})`;
    console.warn(`[tutor] no ${keyName(provider)} configured`);
    return json({ error: 'not_configured', message: `Professor Ollie is not available right now. Please try again later.${detail}` }, 503);
  }
  const blocked = await guard(request, 'tutor');
  if (blocked) return blocked;

  let body: { profile?: TutorProfileInput; messages?: unknown; language?: unknown; mode?: unknown; focus?: unknown; math?: unknown; level?: unknown; stream?: unknown; blocks?: unknown; cardFrom?: unknown; lessonId?: unknown; progress?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const profile = parseProfile(body.profile);
  if (profile && body.cardFrom && typeof body.cardFrom === 'object') return cardFrom(provider, body.cardFrom as { question?: unknown; answer?: unknown });
  const messages = cleanTurns(body.messages);
  if (!profile || messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    return json({ error: 'bad_request', message: 'Missing academic profile or question.' }, 400);
  }

  const language = body.language === 'fr' ? 'fr' : 'en';
  // Blocks only come as a stream, to an app that asked for them and draws maths as LaTeX.
  const lessonBlocks = body.blocks === true && body.stream === true && body.math === 'latex';
  const focus = typeof body.focus === 'string' && profile.subjects.includes(body.focus) ? body.focus : undefined;
  const base = systemPromptFor(profile, {
    language,
    mode: body.mode === 'direct' ? 'direct' : 'guided',
    focus,
    math: body.math === 'latex' ? 'latex' : 'plain',
    level: body.level === 'simpler' || body.level === 'challenge' ? body.level : 'standard',
    lessonBlocks: lessonBlocks,
  });
  const lessonId = typeof body.lessonId === 'string' && /^[a-z0-9-]{1,80}$/i.test(body.lessonId) ? body.lessonId : undefined;
  // Ollie's material for the latest question: the open lesson, the knowledge store's passages, the progress picture.
  const knowledge = tutorKnowledge({ profile, question: messages[messages.length - 1].content, lang: language, focus, lessonId, progress: parseProgress(body.progress, profile) });
  const withKnowledge = (k: TutorKnowledge) => (k.blocks.length ? `${base}\n\n${k.blocks.join('\n\n')}` : base);
  const footer = (k: TutorKnowledge, reply: string) => (k.found ? sourcesFooter(reply, k.found.passages, language) : '');
  // Earlier answers come back as plain words (their blocks were already drawn), and the model tends to copy that style
  // or invent its own tags. A reminder on the latest question keeps follow-ups in the lesson format.
  const asked = lessonBlocks && messages.length > 1 ? withFormatReminder(messages) : messages;
  if (body.stream === true) return streamed(provider, knowledge, withKnowledge, footer, asked, hasSyllabus(profile), request.signal, lessonBlocks);

  try {
    const k = await knowledge;
    const raw = await generateReply(provider, withKnowledge(k), messages);
    // The suggestions Ollie wrote for this answer come back separately, so the student never sees the block itself.
    const answer = splitFollowUps(raw);
    if (!answer.reply) return json({ error: 'empty', message: 'Ollie had nothing to say. Please try again.' }, 502);
    return json({ ...answer, reply: answer.reply + footer(k, answer.reply) });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[tutor] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}

/** The answer as it is written, one JSON object per line (see the top of this file). */
/** The latest question with a short note on the lesson format, for the model only (the student never sees it). */
function withFormatReminder(messages: Turn[]): Turn[] {
  const last = messages[messages.length - 1];
  const note =
    '\n\n(Format note from the app, not from the student: earlier answers above are shown as plain text only because their blocks were already drawn. If this question needs an explanation or lesson, use the lesson format again: a <plan> first, then each block exactly as <block type="KIND">{JSON}</block>. Never write other tags such as <sim> or <callout> on their own.)';
  return [...messages.slice(0, -1), { ...last, content: last.content + note }];
}

function streamed(
  provider: ReturnType<typeof pickProvider>,
  knowledge: Promise<TutorKnowledge>,
  systemFor: (k: TutorKnowledge) => string,
  footerFor: (k: TutorKnowledge, reply: string) => string,
  messages: Turn[],
  syllabus: boolean,
  signal: AbortSignal,
  lessonBlocks = false,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: Record<string, unknown>) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false;
        }
      };
      send({ type: 'status', status: 'reading' });
      const k = await knowledge;
      const system = systemFor(k);
      if (syllabus || k.blocks.length) send({ type: 'status', status: 'syllabus' });
      let first = true;
      // The follow-up block at the end is held back: the student only ever sees the answer itself.
      let raw = '';
      let shown = 0;
      let planSent = false;
      let blocksSent = 0;
      try {
        await streamReply(
          provider,
          system,
          messages,
          (piece) => {
            if (first) {
              first = false;
              send({ type: 'status', status: 'writing' });
            }
            raw += piece;
            if (lessonBlocks) {
              // The outline first, then each block as soon as it is complete, then the text up to the newest point.
              const lesson = parseLesson(raw, false);
              if (lesson.plan && !planSent) {
                planSent = true;
                send({ type: 'plan', items: lesson.plan });
              }
              for (const block of lesson.blocks.slice(blocksSent)) send({ type: 'block', block });
              blocksSent = lesson.blocks.length;
              if (lesson.text.length > shown) {
                send({ type: 'text', text: lesson.text.slice(shown) });
                shown = lesson.text.length;
              }
              return;
            }
            const cut = raw.search(/<\s*follow/i);
            const visible = cut === -1 ? raw.length - 12 : cut;
            if (visible > shown) {
              send({ type: 'text', text: raw.slice(shown, visible) });
              shown = visible;
            }
          },
          { signal, ...(lessonBlocks ? { maxTokens: 3600 } : {}) },
        );
        if (signal.aborted) return;
        if (lessonBlocks) {
          const lesson = parseLesson(raw, true);
          for (const block of lesson.blocks.slice(blocksSent)) send({ type: 'block', block });
          if (lesson.dropped) console.warn(`[tutor] ${lesson.dropped} lesson block(s) could not be used`);
          const reply = lesson.text.trim();
          const { followUps } = splitFollowUps(raw);
          if (!reply) send({ type: 'error', error: 'empty', message: 'Ollie had nothing to say. Please try again.' });
          else send({ type: 'done', reply: reply + footerFor(k, reply), followUps, blocks: lesson.blocks, ...(lesson.plan ? { plan: lesson.plan } : {}) });
          return;
        }
        const answer = splitFollowUps(raw);
        if (!answer.reply) send({ type: 'error', error: 'empty', message: 'Ollie had nothing to say. Please try again.' });
        else {
          // The finished answer carries the credits for the sources Ollie cited (the app shows `reply` as the final text).
          send({ type: 'done', ...answer, reply: answer.reply + footerFor(k, answer.reply) });
        }
      } catch (error) {
        if (error instanceof TutorServerError) send({ type: 'error', error: error.code, message: error.message });
        else {
          console.error('[tutor] unexpected stream failure', error instanceof Error ? error.message : error);
          send({ type: 'error', error: 'server', message: 'Something went wrong. Please try again.' });
        }
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // Already closed by the student leaving.
        }
      }
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}

const CARD_KINDS = ['definition', 'formula', 'idea', 'example'] as const;

/** One revision card from one of Ollie's answers: the key definition, formula, idea or worked example in it. */
async function cardFrom(provider: ReturnType<typeof pickProvider>, input: { question?: unknown; answer?: unknown }): Promise<Response> {
  const question = typeof input.question === 'string' ? input.question.trim().slice(0, 1500) : '';
  const answer = typeof input.answer === 'string' ? input.answer.trim().slice(0, 6000) : '';
  if (!answer) return json({ error: 'bad_request', message: 'There is nothing to save.' }, 400);
  const system = `You turn a tutor's answer into ONE revision flashcard for a student. Use only what the answer says; never add facts.
Return only JSON: {"kind": "definition" | "formula" | "idea" | "example", "front": string, "back": string, "topic": string}
- front: the cue, under 100 characters: a term to define, a question, or the name of a formula or method.
- back: what to remember, under 450 characters, in the answer's own words. Keep maths in LaTeX between $...$ exactly as the answer wrote it.
- topic: the topic in 2 to 5 words.`;
  try {
    const raw = await generateReply(provider, system, [{ role: 'user', content: `Student's question:\n${question || '(none)'}\n\nTutor's answer:\n${answer}` }], { json: true, maxTokens: 600 });
    const data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as { kind?: unknown; front?: unknown; back?: unknown; topic?: unknown };
    const front = typeof data.front === 'string' ? data.front.trim().slice(0, 140) : '';
    const back = typeof data.back === 'string' ? data.back.trim().slice(0, 700) : '';
    if (!front || !back) throw new Error('incomplete card');
    const kind = CARD_KINDS.find((k) => k === data.kind) ?? 'idea';
    const topic = typeof data.topic === 'string' ? data.topic.trim().slice(0, 60) : '';
    return json({ card: { kind, front, back, topic } });
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    console.warn('[tutor] card could not be made', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'The card could not be made. Please try again.' }, 502);
  }
}
