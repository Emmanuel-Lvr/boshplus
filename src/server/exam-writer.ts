import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, resolveSpecialtyId, specialtyTitle } from '@/academic/syllabus';
import type { AcademicProfile } from '@/academic/types';

import { generatePractice, type PracticeQuestion } from './practice';
import { topicsFor, type PracticeTopic } from './practice-topics';
import { rpc, type DbConfig } from './supabase';
import { pickProvider, type Provider } from './tutor-providers';

/**
 * Professor Ollie writing an exam paper on the server (supabase/migrations/0018_exam_writer.sql keeps the job). The paper is
 * planned from the syllabus first (a blueprint: batches of a few questions, each batch on one syllabus topic), then written one
 * batch per call, every question solved again and proof-read before it is kept (src/server/practice.ts), and any shortfall
 * written again once. Nothing about the student goes to the AI beyond their course.
 */

export const BATCH = 5;
export const COUNTS = [10, 20, 40] as const;
export const KINDS = ['mock', 'topics'] as const;
export type PaperKind = (typeof KINDS)[number];
/** The prompt's version, recorded with every paper so a change in how papers are written can be traced. */
export const PROMPT_VERSION = 'exam-writer-v1';
/** Papers one student may ask for in a day. */
export const DAILY = { free: 3, premium: 20 };
/** The shortfall of a batch is written again only when the first round took less than this. */
export const REPLACE_WITHIN_MS = 45_000;
/** At most this many topics can be chosen for a topic paper. */
export const MAX_TOPICS = 3;

export interface BlueprintBatch {
  topic: string;
  hint?: string;
  count: number;
}

/** A subject the student can have a paper written for: their GCE subject, or their HND / BTS programme. */
export interface WriterSubject {
  subjectId: string;
  name: string;
  /** Which topic list it uses: the subject (GCE) or the specialty (HND / BTS). */
  group: string;
}

export function subjectsFor(profile: AcademicProfile): WriterSubject[] {
  if (profile.path === 'HND' || profile.path === 'BTS') {
    const id = resolveSpecialtyId(profile.path, profile.specialization);
    const specialty = getOfficialSpecialty(id);
    const subject = profile.subjects.map(getSubject).find((s) => s?.academicPath === profile.path);
    return id && specialty && subject ? [{ subjectId: subject.id, name: specialtyTitle(specialty), group: id }] : [];
  }
  return profile.subjects.flatMap((id) => {
    const s = getSubject(id);
    return s && s.academicPath === profile.path ? [{ subjectId: s.id, name: s.name, group: s.id }] : [];
  });
}

export const topicsOf = (profile: AcademicProfile, group: string): PracticeTopic[] => topicsFor(profile).find((g) => g.id === group)?.topics ?? [];

/**
 * The plan of a paper: `count` questions in batches of BATCH, each batch on one topic. A full mock spreads over the whole
 * syllabus (evenly spaced from a random start, so two mocks differ); a topic paper turns round the chosen topics. A subject
 * with no topic list is written as a whole.
 */
export function blueprintFor(topics: readonly PracticeTopic[], subjectName: string, kind: PaperKind, chosen: readonly string[], count: number, random: () => number = Math.random): BlueprintBatch[] {
  const batches = Math.ceil(count / BATCH);
  const sizes = Array.from({ length: batches }, (_, i) => (i < batches - 1 ? BATCH : count - BATCH * (batches - 1)));
  let pool: PracticeTopic[];
  if (kind === 'topics') pool = topics.filter((t) => chosen.includes(t.id));
  else if (topics.length <= batches) pool = [...topics];
  else {
    const step = topics.length / batches;
    const start = random() * step;
    pool = Array.from({ length: batches }, (_, i) => topics[Math.floor(start + i * step) % topics.length]);
  }
  if (pool.length === 0) pool = [{ id: 'all', title: subjectName }];
  return sizes.map((n, i) => {
    const t = pool[i % pool.length];
    return { topic: t.title.slice(0, 120), ...(t.hint ? { hint: t.hint.slice(0, 400) } : {}), count: n };
  });
}

export interface WrittenBatch {
  questions: PracticeQuestion[];
  dropped: number;
  replaced: number;
}

/** Writes one batch: the questions the checks keep, and once more for any that were thrown out. */
export async function writeBatch(
  profile: AcademicProfile,
  subjectId: string,
  batch: BlueprintBatch,
  language: 'en' | 'fr',
  provider: Provider = pickProvider(),
  write: typeof generatePractice = generatePractice,
  now: () => number = Date.now,
): Promise<WrittenBatch> {
  const ask = (count: number, avoid: string[] = []) =>
    write({ profile, subjectId: profile.path.startsWith('GCE') ? subjectId : undefined, topic: batch.topic, hint: batch.hint, avoid, language, count }, provider).catch(() => [] as PracticeQuestion[]);
  const began = now();
  const first = await ask(batch.count);
  const short = batch.count - first.length;
  if (short <= 0) return { questions: first.slice(0, batch.count), dropped: 0, replaced: 0 };
  // A second round only when the first was quick, so one call stays well inside the server's time; the paper's 70% floor
  // (0018) decides whether a few short batches still make a paper.
  if (now() - began > REPLACE_WITHIN_MS) return { questions: first, dropped: short, replaced: 0 };
  const more = await ask(short, first.map((q) => q.prompt.slice(0, 90)));
  const seen = new Set(first.map((q) => q.prompt));
  const extra = more.filter((q) => !seen.has(q.prompt)).slice(0, short);
  return { questions: [...first, ...extra], dropped: short, replaced: extra.length };
}

/* ------------------------------------------------------------------------------------------------ database */

export type WriterRefusal = 'bad_request' | 'not_found' | 'quota';

export interface JobSnapshot {
  id: string;
  clientId: string;
  status: 'writing' | 'ready' | 'failed' | 'cancelled';
  subjectId: string;
  subject: string;
  kind: PaperKind;
  language: 'en' | 'fr';
  questionCount: number;
  durationMin: number;
  free: boolean;
  topics: string[];
  batches: number;
  done: number;
  written: number;
  dropped: number;
  replaced: number;
  error: string | null;
  paperRef: string | null;
}

type Reply<T> = { ok: T } | { refusal: WriterRefusal };
const reply = <T>(raw: any): Reply<T> =>
  raw && typeof raw.error === 'string' && !('status' in raw) ? { refusal: (['not_found', 'quota'].includes(raw.error) ? raw.error : 'bad_request') as WriterRefusal } : { ok: raw as T };

export const writerDb = {
  create: async (userId: string, job: Record<string, unknown>, clientId: string, daily: number, config?: DbConfig | null) =>
    reply<JobSnapshot>(await rpc('ex_job_create', { p_user: userId, p_job: job, p_client: clientId, p_daily: daily }, config)),
  claim: async (userId: string, job: string, config?: DbConfig | null) =>
    reply<JobSnapshot & { batch: number | null; topic?: string; hint?: string | null; count?: number }>(await rpc('ex_job_claim', { p_user: userId, p_job: job }, config)),
  put: async (userId: string, job: string, batch: number, written: WrittenBatch, model: Record<string, unknown>, config?: DbConfig | null) =>
    reply<JobSnapshot>(
      await rpc(
        'ex_job_put_batch',
        {
          p_user: userId,
          p_job: job,
          p_batch: batch,
          p_questions: written.questions.map((q) => ({ prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation, hint: q.hint ?? null, verified: q.verified })),
          p_dropped: written.dropped,
          p_replaced: written.replaced,
          p_model: model,
        },
        config,
        12_000,
      ),
    ),
  finish: async (userId: string, job: string, config?: DbConfig | null) => reply<JobSnapshot>(await rpc('ex_job_finish', { p_user: userId, p_job: job }, config)),
  job: async (userId: string, job: string, config?: DbConfig | null) => reply<JobSnapshot>(await rpc('ex_job', { p_user: userId, p_job: job }, config)),
  cancel: async (userId: string, job: string, config?: DbConfig | null) => reply<JobSnapshot>(await rpc('ex_job_cancel', { p_user: userId, p_job: job }, config)),
  papersFor: (userId: string, subjectId: string, config?: DbConfig | null) => rpc<number>('ex_papers_for', { p_user: userId, p_subject: subjectId }, config),
  paper: async (userId: string, ref: string, config?: DbConfig | null) => reply<unknown>(await rpc('ex_paper', { p_user: userId, p_ref: ref }, config)),
};
