import type { AcademicProfile } from '@/academic/types';
import { findLesson, type Lesson } from '@/content';
import type { BankScope } from '@/questions/scope';

import { topicsFor } from './practice-topics';

export type { BankScope };

export interface ScopeContext {
  /** Subject id, for GCE. Absent for HND / BTS. */
  subjectId?: string;
  /** The topic line the writer is given. */
  topic: string;
  hint?: string;
  /** Lesson text the questions must be based on. */
  material?: string;
  /** The writer should spread the questions across several topics. */
  spread?: boolean;
}

/** How many topics one "mixed" request covers. */
export const MIXED_TOPICS = 4;
const MAX_ID = 80;

const id = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= MAX_ID ? v : null);

/** Reads a scope from a request body, or null when it is not one. */
export function parseScope(raw: unknown): BankScope | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (s.kind === 'lesson') {
    const lesson = id(s.id);
    return lesson ? { kind: 'lesson', id: lesson } : null;
  }
  if (s.kind === 'topic') {
    const group = id(s.group);
    const topic = id(s.topic);
    return group && topic ? { kind: 'topic', group, topic } : null;
  }
  if (s.kind === 'mixed') {
    const group = id(s.group);
    const round = typeof s.round === 'number' && Number.isFinite(s.round) ? Math.max(0, Math.floor(s.round)) : 0;
    return group ? { kind: 'mixed', group, round } : null;
  }
  return null;
}

const plain = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/** A lesson as plain text for the question writer: what it teaches, its rules, its worked examples and its key idea. */
export function lessonMaterial(lesson: Lesson, max = 6000): string {
  const lines: string[] = [`Lesson: ${lesson.title}`];
  for (const block of lesson.blocks) {
    switch (block.type) {
      case 'text':
        lines.push(plain(block.text));
        break;
      case 'definition':
        lines.push(`${block.term}: ${plain(block.text)}`);
        break;
      case 'formula':
        lines.push(`${block.title}: ${block.lines.map(plain).join('; ')}`);
        break;
      case 'example':
        lines.push(`Worked example (${plain(block.title)}): ${plain(block.question)} Steps: ${block.steps.map(plain).join(' -> ')}. Answer: ${plain(block.answer)}`);
        break;
      case 'takeaway':
        lines.push(`Key idea: ${plain(block.text)}`);
        break;
      case 'heading':
        lines.push(`## ${plain(block.text)}`);
        break;
      case 'list':
        lines.push(`${plain(block.title)}: ${block.items.map(plain).join('; ')}`);
        break;
      case 'table':
        lines.push(`${plain(block.title)}: ${block.columns.join(' | ')}; ${block.rows.map((r) => r.join(' | ')).join('; ')}`);
        break;
      case 'diagram':
      case 'figure':
        lines.push(`(${block.type === 'diagram' ? 'Diagram' : 'Picture'}: ${plain(block.type === 'diagram' ? block.title : block.caption)})`);
        break;
      // The lesson's own check questions are not material: they are questions.
    }
  }
  return lines.join('\n').slice(0, max);
}

/** Looks up what a scope is about for this student, or null when it does not exist on their path or in their subjects. */
export function resolveScope(profile: AcademicProfile, scope: BankScope): ScopeContext | null {
  const isGce = profile.path === 'GCE_OL' || profile.path === 'GCE_AL';

  if (scope.kind === 'lesson') {
    const ref = findLesson(profile.path, scope.id);
    if (!ref) return null;
    if (isGce && !profile.subjects.includes(ref.course.subjectId)) return null;
    return {
      subjectId: isGce ? ref.course.subjectId : undefined,
      topic: ref.lesson.title,
      hint: `${ref.unit.title}: ${ref.unit.blurb}`,
      material: lessonMaterial(ref.lesson),
    };
  }

  const group = topicsFor(profile).find((g) => g.id === scope.group);
  if (!group || group.topics.length === 0) return null;
  const subjectId = isGce ? group.id : undefined;

  if (scope.kind === 'topic') {
    const topic = group.topics.find((t) => t.id === scope.topic);
    return topic ? { subjectId, topic: topic.title, hint: topic.hint } : null;
  }

  const n = group.topics.length;
  const take = Math.min(MIXED_TOPICS, n);
  const chosen = Array.from({ length: take }, (_, i) => group.topics[(scope.round * MIXED_TOPICS + i) % n]);
  return {
    subjectId,
    topic: `Mixed practice on: ${chosen.map((t) => t.title).join('; ')}`,
    hint: chosen.map((t) => (t.hint ? `${t.title} (${t.hint})` : t.title)).join('. ').slice(0, 700),
    spread: true,
  };
}
