import type { AcademicProfile } from '@/academic';
import type { BankScope } from '@/questions/scope';

import { LONG_POST_TIMEOUT_MS, postJson } from './api';
import { TutorError } from './tutor';

export interface PracticeTopic {
  id: string;
  title: string;
  hint?: string;
}
export interface TopicGroup {
  id: string;
  name: string;
  topics: PracticeTopic[];
}
export interface PracticeQuestion {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  hint?: string;
  /** A second, independent solve agreed with the answer. */
  verified: boolean;
}

const profileBody = (p: AcademicProfile) => ({ path: p.path, subjects: p.subjects, specialization: p.specialization, examDate: p.examDate });

async function call<T>(body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await postJson('/api/practice', body, { timeoutMs: LONG_POST_TIMEOUT_MS });
  } catch {
    throw new TutorError('offline', "I can’t reach my books. Check your internet connection and try again.");
  }
  let data: (T & { error?: string; message?: string }) | undefined;
  try {
    data = (await response.json()) as T & { error?: string; message?: string };
  } catch {
    // Not JSON: handled below.
  }
  if (response.ok && data) return data;
  throw new TutorError('server', data?.message ?? 'Something went wrong. Please try again.');
}

/** The topics of the student's own programme. */
export async function fetchTopics(profile: AcademicProfile): Promise<TopicGroup[]> {
  return (await call<{ groups: TopicGroup[] }>({ kind: 'topics', profile: profileBody(profile) })).groups;
}

/** A fresh set of checked practice questions on one topic. */
export async function generateQuestions(
  profile: AcademicProfile,
  options: { subject?: string; topic: string; hint?: string; language: 'en' | 'fr'; count?: number },
): Promise<PracticeQuestion[]> {
  return (await call<{ questions: PracticeQuestion[] }>({ kind: 'generate', profile: profileBody(profile), ...options })).questions;
}

/**
 * A batch of checked questions for a lesson, a syllabus topic or a mix of topics, written for the student's own path and
 * subjects. `avoid` is the start of questions already saved, so the writer asks something different.
 */
export async function fetchBank(profile: AcademicProfile, scope: BankScope, language: 'en' | 'fr', options: { count?: number; avoid?: string[] } = {}): Promise<PracticeQuestion[]> {
  return (await call<{ questions: PracticeQuestion[] }>({ kind: 'bank', profile: profileBody(profile), scope, language, ...options })).questions;
}
