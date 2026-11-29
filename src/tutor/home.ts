import { getSubject } from '@/academic/subjects';
import type { AcademicProfile } from '@/academic/types';
import type { TopicRecord } from '@/lib/topic-practice';
import type { Mistake } from '@/store/mistakes';
import type { Chat } from '@/store/tutor';

/**
 * What Professor Ollie's home shows, worked out from what the student has really done on this phone: their practice
 * topics, the mistakes they have not fixed, and their chats. Nothing is invented: with no history the mission says it is
 * a starting point, and "continue" is left out.
 */

export function greeting(hour: number, name: string): string {
  const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const first = name.trim().split(/\s+/)[0];
  return first && first !== 'Student' ? `${part}, ${first}` : part;
}

/** Whole days from today to the exam date (`YYYY-MM-DD`), or null when there is none or it has passed. */
export function daysToExam(examDate: string | undefined, now: Date = new Date()): number | null {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const [y, m, d] = examDate.split('-').map(Number);
  const exam = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((exam - today) / 86_400_000);
  return days >= 0 ? days : null;
}

export interface Mission {
  /** What to study. */
  title: string;
  subjectId: string | null;
  subjectName: string | null;
  /** Why, in the student's own numbers. */
  reason: string;
  /** What is sent to Ollie when they start. */
  prompt: string;
  /** Where it came from: their practice, their mistakes, or a first step with no history yet. */
  source: 'topic' | 'mistakes' | 'start';
}

const mine = (profile: AcademicProfile) => new Set(profile.subjects);

/**
 * Today's mission: the weakest topic practised (best score under 70%, latest first among equals), else the subject with
 * the most unfixed mistakes, else a first look at the student's first subject.
 */
export function mission(profile: AcademicProfile, topics: readonly TopicRecord[], mistakes: readonly Mistake[]): Mission | null {
  const subjects = mine(profile);
  const weak = topics
    .filter((t) => subjects.has(t.subjectId) && t.total > 0 && t.best / t.total < 0.7)
    .sort((a, b) => a.best / a.total - b.best / b.total || b.at - a.at)[0];
  if (weak) {
    return {
      title: weak.title,
      subjectId: weak.subjectId,
      subjectName: weak.subjectName,
      reason: `Your best score on it so far is ${weak.best} out of ${weak.total}. A short explanation and a fresh try usually fixes that.`,
      prompt: `Teach me ${weak.title} (${weak.subjectName}) step by step, then give me one question to try. My best score on it is ${weak.best}/${weak.total}.`,
      source: 'topic',
    };
  }
  const bySubject = new Map<string, number>();
  for (const m of mistakes) if (m.subjectId && subjects.has(m.subjectId)) bySubject.set(m.subjectId, (bySubject.get(m.subjectId) ?? 0) + 1);
  const most = [...bySubject.entries()].sort((a, b) => b[1] - a[1])[0];
  if (most) {
    const name = getSubject(most[0])?.name ?? most[0];
    const labels = [...new Set(mistakes.filter((m) => m.subjectId === most[0]).map((m) => m.label).filter(Boolean))].slice(0, 2);
    return {
      title: `Your ${name} mistakes`,
      subjectId: most[0],
      subjectName: name,
      reason: `${most[1]} ${name} question${most[1] === 1 ? ' is' : 's are'} still waiting to be put right${labels.length ? `, from ${labels.join(' and ')}` : ''}.`,
      prompt: `Help me with the ${name} topics I keep getting wrong${labels.length ? ` (${labels.join(', ')})` : ''}: explain the key idea, then give me one question to try.`,
      source: 'mistakes',
    };
  }
  const first = profile.subjects[0];
  if (!first) return null;
  const name = getSubject(first)?.name ?? first;
  return {
    title: `Get started with ${name}`,
    subjectId: first,
    subjectName: name,
    reason: "You haven’t practised yet, so here is a good first step: the big ideas of the subject and how it is examined.",
    prompt: `Give me an overview of ${name}: the main topics, what the exam usually asks, and where I should start.`,
    source: 'start',
  };
}

/** The chat to carry on: the latest one with an answer in it, from the last week. */
export function continueChat(chats: readonly Chat[], now: number = Date.now()): Chat | null {
  const recent = chats.find((c) => c.messages.some((m) => m.role === 'assistant' && !m.error));
  return recent && now - recent.updatedAt < 7 * 86_400_000 ? recent : null;
}

/** "today", "yesterday", "3 days ago". */
export function ago(at: number, now: number = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

export interface SubjectCard {
  id: string;
  name: string;
  icon: string;
  key: string;
  /** The topic practised most recently in it. */
  lastTopic: string | null;
  /** Average best score across its practised topics, 0..1, or null with none. */
  progress: number | null;
}

export function subjectCards(profile: AcademicProfile, topics: readonly TopicRecord[]): SubjectCard[] {
  return profile.subjects.flatMap((id) => {
    const s = getSubject(id);
    if (!s) return [];
    const mineTopics = topics.filter((t) => t.subjectId === id && t.total > 0).sort((a, b) => b.at - a.at);
    const progress = mineTopics.length ? mineTopics.reduce((n, t) => n + t.best / t.total, 0) / mineTopics.length : null;
    return [{ id, name: s.name, icon: s.icon, key: s.key, lastTopic: mineTopics[0]?.title ?? null, progress }];
  });
}
