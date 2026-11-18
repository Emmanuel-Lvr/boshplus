/**
 * The lesson planner: turns a GCE subject's syllabus into the list of lessons to write, so a whole course can be
 * generated in one go (scripts/knowledge/lessons.mjs) instead of one topic typed at a time.
 *
 *   - the topics come from the syllabuses the app already holds (practice-topics: the GCE Board's list, or the outline),
 *     in syllabus order; each topic becomes one unit;
 *   - the AI splits a broad topic into 1 to 4 focused lessons of 8 to 15 minutes (one small call for the whole subject);
 *     without the AI, or when its answer is unusable, each topic is one lesson;
 *   - each planned lesson says whether the app already teaches it (an app lesson with nearly the same title), so the
 *     generator can skip it.
 *
 * HND and BTS programmes are planned from their course map (server/programmes.ts): each course is a unit and each of its
 * chapters a lesson (a course with no chapters listed is one lesson), with no AI call: the programmes are already split.
 *
 * Nothing is written here: the plan is only a list.
 */

import type { AcademicPath } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { getCourses } from '@/content';
import { keyWords } from '@/server/knowledge/wiki';
import { syllabusTopicsOf } from '@/server/practice-topics';
import { courseUnit, getProgramme } from '@/server/programmes';
import { generateReply, type Provider } from '@/server/tutor-providers';

export interface PlannedLesson {
  /** The syllabus topic it belongs to: the unit it goes into. */
  unit: string;
  /** Place in the whole plan, from 1. */
  order: number;
  /** What to write the lesson on (the lesson engine's `topic`). */
  topic: string;
  /** The syllabus wording for it (the lesson engine's `hint`). */
  hint: string;
  /** The title of the app lesson that already teaches this, or null. */
  covered: string | null;
}

export interface LessonPlan {
  /** A GCE subject id, or an HND/BTS specialty id (the whole programme). */
  subjectId: string;
  subject: string;
  path: AcademicPath;
  /** The language the lessons should be written in by default (French for BTS). */
  lang: 'en' | 'fr';
  /** True when the AI split the topics into lessons; false when each topic is one lesson. */
  split: boolean;
  lessons: PlannedLesson[];
}

export class PlanError extends Error {}

const cleanTopic = (t: string) => t.replace(/\s*\((lower|upper) sixth\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();

/** The app lesson (of this subject and path) whose title shares most of the topic's words, or null. */
export function coveredBy(topic: string, path: AcademicPath, subjectId: string): string | null {
  const want = new Set(keyWords(cleanTopic(topic)));
  if (want.size === 0) return null;
  for (const course of getCourses(path)) {
    if (course.subjectId !== subjectId) continue;
    for (const unit of course.units)
      for (const lesson of unit.lessons) {
        const have = new Set(keyWords(lesson.title));
        const shared = [...want].filter((w) => have.has(w)).length;
        // Most of the words on both sides: "Osmosis" is covered by "Osmosis and diffusion", not by "Cells".
        if (shared / want.size >= 0.6 && shared / Math.max(have.size, 1) >= 0.5) return lesson.title;
      }
  }
  return null;
}

interface SplitAnswer {
  units?: { i?: number; lessons?: { title?: string; focus?: string }[] }[];
}

/** Reads the AI's split, keeping only well-formed lessons, at most 4 per topic. Topics it skipped stay one lesson. */
export function readSplit(raw: string, count: number): Map<number, { title: string; focus: string }[]> {
  const out = new Map<number, { title: string; focus: string }[]>();
  let parsed: SplitAnswer;
  try {
    parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as SplitAnswer;
  } catch {
    return out;
  }
  for (const u of parsed.units ?? []) {
    if (!Number.isInteger(u.i) || (u.i as number) < 0 || (u.i as number) >= count) continue;
    const lessons = (u.lessons ?? [])
      .filter((l): l is { title: string; focus?: string } => typeof l.title === 'string' && l.title.trim().length >= 3 && l.title.length <= 90)
      .slice(0, 4)
      .map((l) => ({ title: l.title.trim(), focus: typeof l.focus === 'string' ? l.focus.trim().slice(0, 300) : '' }));
    if (lessons.length) out.set(u.i as number, lessons);
  }
  return out;
}

/** The lessons to write for a GCE subject, in syllabus order. `provider` null plans without the AI (one lesson per topic). */
export async function planSubject(subjectId: string, path: AcademicPath, provider: Provider | null): Promise<LessonPlan> {
  const programme = getProgramme(subjectId);
  if (programme) {
    if (programme.path !== path) throw new PlanError('Unknown programme for this level.');
    const lessons: PlannedLesson[] = [];
    for (const course of programme.courses) {
      const unit = courseUnit(course);
      const parts = course.chapters.length ? course.chapters : [course.name];
      for (const chapter of parts) lessons.push({ unit, order: lessons.length + 1, topic: chapter.slice(0, 200), hint: `${course.name}: ${chapter}`.slice(0, 600), covered: null });
    }
    return { subjectId, subject: programme.title, path, lang: programme.lang, split: false, lessons };
  }
  const subject = getSubject(subjectId);
  if (!subject || subject.academicPath !== path) throw new PlanError('Unknown subject for this level.');
  if (path !== 'GCE_OL' && path !== 'GCE_AL') throw new PlanError('Only GCE O and A Level subjects can be planned for now.');
  const topics = syllabusTopicsOf(subjectId, path);
  if (topics.length === 0) throw new PlanError('No syllabus topics are held for this subject.');

  let split = new Map<number, { title: string; focus: string }[]>();
  if (provider) {
    const level = path === 'GCE_OL' ? 'GCE Ordinary Level (ages 14 to 16)' : 'GCE Advanced Level (ages 16 to 19)';
    const system = `You plan lessons for BoshPlus, an exam-preparation app for students in Cameroon. Subject: ${subject.name}. Level: ${level}.
Split each syllabus topic into 1 to 4 lessons that together cover everything its description lists, in teaching order. A lesson takes 8 to 15 minutes to read and has one clear focus. A narrow topic stays one lesson. Lesson titles are short (2 to 8 words), in English, like a textbook chapter heading. "focus" lists what that lesson covers, in the syllabus's own words.
Return ONLY JSON: {"units":[{"i":<topic number>,"lessons":[{"title":string,"focus":string}]}]}`;
    const list = topics.map((t, i) => `${i}. ${cleanTopic(t.title)}${t.hint ? `: ${t.hint}` : ''}`).join('\n');
    try {
      const raw = await generateReply(provider, system, [{ role: 'user', content: `Syllabus topics:\n${list}` }], { json: true, maxTokens: 6000, timeoutMs: 60_000 });
      split = readSplit(raw, topics.length);
    } catch {
      // The AI is busy: the plan falls back to one lesson per topic.
    }
  }

  const lessons: PlannedLesson[] = [];
  topics.forEach((t, i) => {
    const unit = cleanTopic(t.title);
    const parts = split.get(i) ?? [{ title: unit, focus: t.hint ?? '' }];
    for (const part of parts) {
      lessons.push({ unit, order: lessons.length + 1, topic: part.title, hint: part.focus || t.hint || '', covered: coveredBy(part.title, path, subjectId) });
    }
  });
  return { subjectId, subject: subject.name, path, lang: 'en', split: split.size > 0, lessons };
}
