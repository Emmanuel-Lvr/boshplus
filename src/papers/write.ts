import { getSubject } from '@/academic/subjects';
import { resolveSpecialtyId, getOfficialSpecialty, specialtyTitle } from '@/academic/syllabus';
import type { AcademicProfile } from '@/academic/types';
import type { PastPaper } from '@/data/past-questions';
import { fetchBank, type PracticeQuestion } from '@/lib/practice';
import { toBankQuestions, toQuiz } from '@/questions/bank';
import type { BankScope } from '@/questions/scope';
import { useAiPapers } from '@/store/ai-papers';

/** One request writes about this many questions before the second check drops any it disagrees with. */
export const PAPER_BATCH = 10;
/** A paper is built from this many batches, each on a different set of syllabus topics. */
export const PAPER_BATCHES = 3;
/** A paper never has more questions than this, and a set smaller than the minimum is not worth calling a paper. */
export const PAPER_MAX = 20;
export const PAPER_MIN = 8;
/** Minutes allowed per question. */
export const MINUTES_PER_QUESTION = 2;

export type WriteStatus = 'ok' | 'offline' | 'no-consent' | 'failed' | 'too-few';

export interface PaperSubject {
  /** The subject the paper belongs to (it gives the colour and icon). */
  subjectId: string;
  /** What the paper is about, in words. */
  name: string;
  /** Which syllabus the questions come from: the subject (GCE) or the programme (HND / BTS). */
  group: string;
}

/** The papers a student can ask for: one series per subject (GCE), or one for their programme (HND / BTS). */
export function paperSubjects(profile: AcademicProfile): PaperSubject[] {
  if (profile.path === 'HND' || profile.path === 'BTS') {
    const id = resolveSpecialtyId(profile.path, profile.specialization);
    const specialty = getOfficialSpecialty(id);
    const subject = profile.subjects.map(getSubject).find((s) => s?.academicPath === profile.path);
    return id && specialty && subject ? [{ subjectId: subject.id, name: specialtyTitle(specialty), group: id }] : [];
  }
  return profile.subjects.flatMap((id) => {
    const subject = getSubject(id);
    return subject && subject.academicPath === profile.path ? [{ subjectId: subject.id, name: subject.name, group: subject.id }] : [];
  });
}

/** The number the next paper in a subject's series gets. */
export const nextPaperNumber = (papers: readonly PastPaper[], subjectId: string): number =>
  papers.filter((p) => p.subjectId === subjectId).reduce((max, p) => Math.max(max, p.paper), 0) + 1;

/** Only the first paper of a subject is free; more need Premium (as the library has always worked). */
export const paperIsFree = (number: number): boolean => number === 1;

export interface WriteDeps {
  fetch: (profile: AcademicProfile, scope: BankScope, language: 'en' | 'fr', options: { count?: number; avoid?: string[] }) => Promise<PracticeQuestion[]>;
  consented: () => boolean;
  save: (paper: PastPaper) => void;
  now: () => number;
  random: () => number;
}

const defaults = (consented: () => boolean): WriteDeps => ({ fetch: fetchBank, consented, save: (p) => useAiPapers.getState().add(p), now: Date.now, random: Math.random });

const isOffline = (error: unknown) => !!error && typeof error === 'object' && (error as { code?: unknown }).code === 'offline';

/** Mixes questions so a paper does not run topic by topic in the order the batches came back. */
function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Writes the next practice paper for one subject: a few batches of questions, each on different syllabus topics, every one
 * double-checked by the server. The paper is saved only when enough questions survived, and is fixed from then on.
 */
export async function writePaper(
  profile: AcademicProfile,
  subject: PaperSubject,
  number: number,
  language: 'en' | 'fr',
  consented: () => boolean,
  deps: WriteDeps = defaults(consented),
): Promise<{ status: WriteStatus; paper?: PastPaper; message?: string }> {
  if (!deps.consented()) return { status: 'no-consent' };
  const first = (number - 1) * PAPER_BATCHES;
  const settled = await Promise.allSettled(
    Array.from({ length: PAPER_BATCHES }, (_, i) => deps.fetch(profile, { kind: 'mixed', group: subject.group, round: first + i }, language, { count: PAPER_BATCH })),
  );
  const batches = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (batches.length === 0) {
    const reason = (settled[0] as PromiseRejectedResult).reason;
    return { status: isOffline(reason) ? 'offline' : 'failed', message: reason instanceof Error ? reason.message : undefined };
  }

  const seen = new Set<string>();
  const kept = batches
    .flatMap((b) => toBankQuestions(b))
    .filter((q) => !seen.has(q.id) && !!seen.add(q.id));
  if (kept.length < PAPER_MIN) return { status: 'too-few' };

  const questions = shuffle(kept, deps.random).slice(0, PAPER_MAX).map(toQuiz);
  const createdAt = deps.now();
  const paper: PastPaper = {
    id: `ai-${profile.path}-${subject.subjectId}-${createdAt.toString(36)}`,
    academicPath: profile.path,
    subjectId: subject.subjectId,
    subject: subject.name,
    year: new Date(createdAt).getFullYear(),
    paper: number,
    label: `Practice Paper ${number}`,
    title: 'AI-written · exam style',
    durationMin: questions.length * MINUTES_PER_QUESTION,
    difficulty: 'Medium',
    free: paperIsFree(number),
    questions,
    ai: true,
    createdAt,
  };
  deps.save(paper);
  return { status: 'ok', paper };
}
