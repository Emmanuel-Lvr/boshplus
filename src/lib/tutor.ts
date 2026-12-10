import { fetch as streamFetch } from 'expo/fetch';

import type { AcademicProfile } from '@/academic';
import { apiHeaders, postJson, serverUrl } from '@/lib/api';
import type { LearningSnapshot } from '@/lib/learning-snapshot';
import { answerAsText, checkBlocks, type PlanItem, type TutorBlock } from '@/lib/tutor-blocks';
import type { ChatMessage } from '@/store/tutor';

export type TutorErrorCode = 'not_configured' | 'rate_limited' | 'offline' | 'unavailable' | 'server';

/** A failure with wording that is safe to show the student as it is. */
export class TutorError extends Error {
  constructor(
    readonly code: TutorErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** Professor Ollie's answer, and the questions he suggests the student might ask next (none when he did not write any). */
export interface TutorAnswer {
  reply: string;
  followUps: string[];
}

/**
 * Asks Professor Ollie. The request goes to our own server route (`/api/tutor`), which holds the AI key,
 * builds the system prompt from the academic profile, and calls the model. Failed bubbles are not sent as history.
 */
export async function askTutor(
  profile: AcademicProfile,
  thread: ChatMessage[],
  language: 'en' | 'fr' = 'en',
  options: { mode?: 'guided' | 'direct'; focus?: string } = {},
): Promise<TutorAnswer> {
  const messages = thread.filter((m) => !m.error).map((m) => ({ role: m.role, content: answerAsText(m.text, m.blocks) }));
  let response: Response;
  try {
    response = await postJson('/api/tutor', { profile: { path: profile.path, subjects: profile.subjects, specialization: profile.specialization, examDate: profile.examDate }, messages, language, mode: options.mode, focus: options.focus });
  } catch {
    throw new TutorError('offline', "I can’t reach my books. Check your internet connection and try again.");
  }
  let data: { reply?: string; followUps?: unknown; error?: string; message?: string } = {};
  try {
    data = await response.json();
  } catch {
    // Not JSON: handled below as a server error.
  }
  if (response.ok && data.reply) {
    const followUps = Array.isArray(data.followUps) ? data.followUps.filter((q): q is string => typeof q === 'string' && !!q.trim()).slice(0, 3) : [];
    return { reply: data.reply, followUps };
  }
  const code = (['not_configured', 'rate_limited', 'unavailable'] as const).find((c) => c === data.error) ?? 'server';
  throw new TutorError(code, data.message ?? 'Something went wrong. Please try again.');
}

/**
 * How long the stream may go quiet before it counts as a dropped connection. The server tries at most two models, giving
 * each 20 s to start (src/server/tutor-providers.ts), and then sends text steadily; a full minute of silence means the
 * phone lost the connection without hearing about it, which on a mobile network can otherwise leave the answer
 * "writing" for ever.
 */
export const STREAM_STALL_MS = 60_000;

/** What Ollie is really doing, as the server reports it. */
export type TutorStatus = 'reading' | 'syllabus' | 'writing';

export interface StreamOptions {
  mode?: 'guided' | 'direct';
  focus?: string;
  level?: 'simpler' | 'standard' | 'challenge';
  signal?: AbortSignal;
  onStatus?: (status: TutorStatus) => void;
  /** The answer so far, each time a piece arrives (follow-up suggestions never appear in it). */
  onText?: (soFar: string) => void;
  /** The lesson the chat was opened from: Ollie reads its notes first. */
  lessonId?: string;
  /** Topic names and counts only (see learning-snapshot.ts); used for this answer, never stored on the server. */
  progress?: LearningSnapshot | null;
  /** Ask for lesson blocks (diagrams, quizzes, graphs...) inside the answer. */
  blocks?: boolean;
  /** The lesson's outline, when Ollie announces one. */
  onPlan?: (items: PlanItem[]) => void;
  /** The blocks so far, each time a new one is ready. */
  onBlocks?: (blocks: TutorBlock[]) => void;
}

/** A streamed answer: the text (with a placeholder where each block sits), the blocks and the outline. */
export interface StreamedAnswer extends TutorAnswer {
  stopped: boolean;
  blocks: TutorBlock[];
  plan?: PlanItem[];
}

/** A failure part-way: what had already arrived is kept, so the student does not lose it. */
export class TutorStreamError extends TutorError {
  constructor(
    code: TutorErrorCode,
    message: string,
    readonly partial: string,
    readonly blocks: TutorBlock[] = [],
  ) {
    super(code, message);
  }
}

/**
 * Asks Professor Ollie and reads his answer as it is written (`/api/tutor` with `stream: true`, maths as LaTeX). Resolves
 * with the finished answer; aborting `signal` (Stop) closes the request, so the server stops the model, and resolves with
 * what had arrived. Failures part-way throw `TutorStreamError` carrying the text so far.
 */
export async function streamTutor(profile: AcademicProfile, thread: ChatMessage[], language: 'en' | 'fr' = 'en', options: StreamOptions = {}): Promise<StreamedAnswer> {
  const messages = thread.filter((m) => !m.error).map((m) => ({ role: m.role, content: answerAsText(m.text, m.blocks) }));
  let soFar = '';
  let blocks: TutorBlock[] = [];
  let plan: PlanItem[] | undefined;
  // Our own controller: the student's Stop (options.signal) closes it, and so does a stalled connection. Only Stop
  // counts as "stopped"; a stall is reported as a dropped connection.
  const controller = new AbortController();
  const stop = () => controller.abort();
  options.signal?.addEventListener('abort', stop);
  if (options.signal?.aborted) controller.abort();
  let stalled = false;
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let cancelRead: (() => void) | undefined;
  const awake = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      stalled = true;
      controller.abort();
      cancelRead?.();
    }, STREAM_STALL_MS);
  };
  awake();
  try {
    return await readStream();
  } finally {
    clearTimeout(stallTimer);
    options.signal?.removeEventListener('abort', stop);
  }

  async function readStream(): Promise<StreamedAnswer> {
  let response: Awaited<ReturnType<typeof streamFetch>>;
  try {
    response = await streamFetch(serverUrl('/api/tutor'), {
      method: 'POST',
      headers: await apiHeaders(),
      body: JSON.stringify({
        profile: { path: profile.path, subjects: profile.subjects, specialization: profile.specialization, examDate: profile.examDate },
        messages,
        language,
        mode: options.mode,
        focus: options.focus,
        level: options.level,
        lessonId: options.lessonId,
        progress: options.progress ?? undefined,
        math: 'latex',
        stream: true,
        blocks: options.blocks ? true : undefined,
      }),
      signal: controller.signal,
    });
  } catch {
    if (options.signal?.aborted) return { reply: '', followUps: [], stopped: true, blocks: [] };
    throw new TutorStreamError('offline', "I can’t reach my books. Check your internet connection and try again.", '');
  }
  if (!response.ok || !response.body) {
    let data: { error?: string; message?: string } = {};
    try {
      data = await response.json();
    } catch {
      // Not JSON: a server error.
    }
    const code = (['not_configured', 'rate_limited', 'unavailable'] as const).find((c) => c === data.error) ?? 'server';
    throw new TutorStreamError(code, data.message ?? 'Something went wrong. Please try again.', '');
  }
  const reader = response.body.getReader();
  cancelRead = () => void Promise.resolve(reader.cancel?.()).catch(() => {});
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      awake();
      const { value, done } = await reader.read();
      if (stalled) throw new Error('stalled');
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line) continue;
        let event: { type?: string; status?: string; text?: string; reply?: string; followUps?: unknown; error?: string; message?: string; block?: unknown; blocks?: unknown; items?: unknown; plan?: unknown };
        try {
          event = JSON.parse(line);
        } catch {
          continue; // A garbled line is skipped; the next ones still count.
        }
        if (event.type === 'status' && (event.status === 'reading' || event.status === 'syllabus' || event.status === 'writing')) options.onStatus?.(event.status);
        else if (event.type === 'plan' && Array.isArray(event.items)) {
          plan = cleanPlan(event.items);
          if (plan.length) options.onPlan?.(plan);
        } else if (event.type === 'block') {
          // Checked again here: the app draws only what passes its own rules.
          const [block] = checkBlocks([event.block]);
          if (block && !blocks.some((b) => b.id === block.id)) {
            blocks = [...blocks, block];
            options.onBlocks?.(blocks);
          }
        } else if (event.type === 'text' && typeof event.text === 'string') {
          soFar += event.text;
          options.onText?.(soFar);
        } else if (event.type === 'done' && typeof event.reply === 'string') {
          const followUps = Array.isArray(event.followUps) ? event.followUps.filter((q): q is string => typeof q === 'string' && !!q.trim()).slice(0, 3) : [];
          const finalBlocks = event.blocks === undefined ? blocks : checkBlocks(event.blocks);
          const finalPlan = Array.isArray(event.plan) ? cleanPlan(event.plan) : plan;
          return { reply: event.reply, followUps, stopped: false, blocks: finalBlocks, plan: finalPlan?.length ? finalPlan : undefined };
        } else if (event.type === 'error') {
          const code = (['not_configured', 'rate_limited', 'unavailable'] as const).find((c) => c === event.error) ?? 'server';
          throw new TutorStreamError(code, event.message ?? 'Something went wrong. Please try again.', soFar, blocks);
        }
      }
    }
  } catch (error) {
    if (options.signal?.aborted) return { reply: soFar, followUps: [], stopped: true, blocks, plan };
    if (error instanceof TutorStreamError) throw error;
    throw new TutorStreamError('offline', 'The connection dropped before Ollie finished.', soFar, blocks);
  }
  if (options.signal?.aborted) return { reply: soFar, followUps: [], stopped: true, blocks, plan };
  // The stream ended without its last line: keep what arrived, and say so.
  throw new TutorStreamError('server', 'The answer was cut off before Ollie finished.', soFar, blocks);
  }
}

const PLAN_KINDS = new Set(['text', 'equation', 'steps', 'quiz', 'cards', 'table', 'code', 'diagram', 'graph', 'chart', 'sim', 'model3d', 'callout']);
/** The outline from the server, kept to known kinds and short labels. */
function cleanPlan(items: unknown[]): PlanItem[] {
  return items
    .filter((i): i is { kind: string; label: string } => !!i && typeof i === 'object' && typeof (i as { kind?: unknown }).kind === 'string' && typeof (i as { label?: unknown }).label === 'string')
    .filter((i) => PLAN_KINDS.has(i.kind))
    .map((i) => ({ kind: i.kind as PlanItem['kind'], label: i.label.trim().slice(0, 32) }))
    .filter((i) => i.label)
    .slice(0, 10);
}

export interface CardDraft {
  kind: 'definition' | 'formula' | 'idea' | 'example';
  front: string;
  back: string;
  topic: string;
}

/** One revision card made from an answer (the key definition, formula, idea or example in it). */
export async function makeCard(profile: AcademicProfile, question: string, answer: string): Promise<CardDraft> {
  let response: Response;
  try {
    response = await postJson('/api/tutor', { profile: { path: profile.path, subjects: profile.subjects }, cardFrom: { question, answer } }, { timeoutMs: 60_000 });
  } catch {
    throw new TutorError('offline', "I can’t reach my books. Check your internet connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as { card?: CardDraft; error?: string; message?: string };
  if (response.ok && data.card) return data.card;
  const code = (['not_configured', 'rate_limited', 'unavailable'] as const).find((c) => c === data.error) ?? 'server';
  throw new TutorError(code, data.message ?? 'The card could not be made. Please try again.');
}
