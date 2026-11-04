import type { PastPaper } from '@/data/past-questions';
import type { LocalAttempt } from '@/exams/store';
import type { TopicRecord } from '@/lib/topic-practice';
import { addDays, dayKey } from '@/lib/progress';

/**
 * Readiness, trends and Smart Revision, from the student's own practice only: exams handed in (src/exams, with a result by
 * topic for papers Ollie wrote on the server) and topic drills (src/store/topicPractice.ts). Nothing is estimated from other
 * students, and a subject with too little practice says so instead of showing a number. Readiness is a study guide, not a
 * prediction of the exam result.
 */

/** One sitting: an exam handed in, or a topic drill. */
export interface Evidence {
  /** The subject id or, for HND / BTS topic drills, the programme id (see `SubjectRef`). */
  subjectId: string;
  at: number;
  right: number;
  total: number;
  kind: 'exam' | 'drill';
  topics: { topic: string; right: number; total: number }[];
  /** For an exam: the attempt, to open its results. */
  clientId?: string;
  label?: string;
}

/** A subject as the student sees it, with every id its practice may be filed under. */
export interface SubjectRef {
  subjectId: string;
  name: string;
  ids: string[];
}

export function evidenceFrom(attempts: Readonly<Record<string, LocalAttempt>>, papers: readonly PastPaper[], drills: Readonly<Record<string, TopicRecord>>): Evidence[] {
  const byId = new Map(papers.map((p) => [p.id, p]));
  const exams = Object.values(attempts).flatMap((a): Evidence[] => {
    const paper = byId.get(a.paperRef);
    if (a.status !== 'handed_in' || !a.result || !paper) return [];
    const answered = a.result.right + a.result.wrong + a.result.blank;
    return [{ subjectId: paper.subjectId, at: a.handedInAt ?? a.startedAt, right: a.result.right, total: answered, kind: 'exam', topics: a.result.topics, clientId: a.clientId, label: `${paper.subject} · ${paper.label}` }];
  });
  const sets = Object.values(drills).map((d): Evidence => ({ subjectId: d.subjectId, at: d.at, right: d.last, total: d.total, kind: 'drill', topics: [{ topic: d.title, right: d.last, total: d.total }] }));
  return [...exams, ...sets].filter((e) => e.total > 0).sort((a, b) => a.at - b.at);
}

/** At least this much practice before a subject gets a readiness number. */
export const MIN_SESSIONS = 3;
export const MIN_ANSWERED = 30;
/** How fast old practice counts less: half as much every two weeks. */
const HALF_LIFE_DAYS = 14;
const DAY = 86_400_000;

export type Trend = 'rising' | 'steady' | 'falling';

export interface Readiness {
  subjectId: string;
  name: string;
  sessions: number;
  answered: number;
  /** null until there is enough practice (`MIN_SESSIONS` and `MIN_ANSWERED`). */
  score: number | null;
  trend: Trend | null;
  /** The weakest topic with at least 3 questions answered. */
  weakest: TopicStat | null;
  lastAt: number | null;
}

export interface TopicStat {
  subjectId: string;
  topic: string;
  right: number;
  total: number;
  lastAt: number;
}

const share = (e: Pick<Evidence, 'right' | 'total'>) => e.right / Math.max(1, e.total);

export function topicStats(evidence: readonly Evidence[]): TopicStat[] {
  const map = new Map<string, TopicStat>();
  for (const e of evidence) {
    for (const t of e.topics) {
      const key = `${e.subjectId}|${t.topic.toLowerCase()}`;
      const cur = map.get(key) ?? { subjectId: e.subjectId, topic: t.topic, right: 0, total: 0, lastAt: 0 };
      cur.right += t.right;
      cur.total += t.total;
      cur.lastAt = Math.max(cur.lastAt, e.at);
      map.set(key, cur);
    }
  }
  return [...map.values()];
}

const weakestOf = (stats: readonly TopicStat[]) =>
  stats
    .filter((s) => s.total >= 3)
    .sort((a, b) => share(a) - share(b) || a.lastAt - b.lastAt)[0] ?? null;

export function readinessFor(subject: SubjectRef, evidence: readonly Evidence[], now: number): Readiness {
  const mine = evidence.filter((e) => subject.ids.includes(e.subjectId));
  const answered = mine.reduce((n, e) => n + e.total, 0);
  const lastAt = mine.length ? mine[mine.length - 1].at : null;
  const weakest = weakestOf(topicStats(mine.map((e) => ({ ...e, subjectId: subject.subjectId }))));
  const base = { subjectId: subject.subjectId, name: subject.name, sessions: mine.length, answered, weakest, lastAt };
  if (mine.length < MIN_SESSIONS || answered < MIN_ANSWERED) return { ...base, score: null, trend: null };

  let weighted = 0;
  let weights = 0;
  for (const e of mine) {
    const w = e.total * 0.5 ** (Math.max(0, now - e.at) / DAY / HALF_LIFE_DAYS);
    weighted += share(e) * w;
    weights += w;
  }
  const accuracy = weights > 0 ? weighted / weights : 0;
  const volume = Math.min(1, answered / 150);
  const score = Math.round(100 * (0.85 * accuracy + 0.15 * volume));

  let trend: Trend | null = null;
  if (mine.length >= 4) {
    const avg = (list: readonly Evidence[]) => list.reduce((n, e) => n + share(e), 0) / list.length;
    const diff = (avg(mine.slice(-2)) - avg(mine.slice(-4, -2))) * 100;
    trend = diff > 5 ? 'rising' : diff < -5 ? 'falling' : 'steady';
  }
  return { ...base, score, trend };
}

/** The average readiness of the subjects that have one, or null when none does yet. */
export function overall(list: readonly Readiness[]): number | null {
  const scored = list.filter((r) => r.score !== null);
  return scored.length ? Math.round(scored.reduce((n, r) => n + (r.score as number), 0) / scored.length) : null;
}

export interface SmartPick {
  subjectId: string;
  subject: string;
  topic: string;
  missed: number;
  asked: number;
  daysSince: number;
}

/**
 * What to revise next, and why: the topic with the lowest share of right answers (at least 3 asked), across the student's
 * subjects; between equals, the one left longest. Null until there is a topic to go on.
 */
export function smartRevision(subjects: readonly SubjectRef[], evidence: readonly Evidence[], now: number): SmartPick | null {
  const picks = subjects.flatMap((s) => {
    const w = weakestOf(topicStats(evidence.filter((e) => s.ids.includes(e.subjectId)).map((e) => ({ ...e, subjectId: s.subjectId }))));
    return w && w.right < w.total ? [{ s, w }] : [];
  });
  const best = picks.sort((a, b) => share(a.w) - share(b.w) || a.w.lastAt - b.w.lastAt)[0];
  if (!best) return null;
  return { subjectId: best.s.subjectId, subject: best.s.name, topic: best.w.topic, missed: best.w.total - best.w.right, asked: best.w.total, daysSince: Math.max(0, Math.floor((now - best.w.lastAt) / DAY)) };
}

/** Questions answered on each of the last 7 days, oldest first (from the study log). */
export function week(daily: Readonly<Record<string, { questions: number }>>, today: string = dayKey()): { day: string; questions: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    return { day, questions: daily[day]?.questions ?? 0 };
  });
}

/** The colour band of a readiness or a topic's share. */
export const band = (pct: number): 'strong' | 'getting' | 'weak' => (pct >= 70 ? 'strong' : pct >= 50 ? 'getting' : 'weak');
