/**
 * Quality control for generated lessons. Checks, without any AI call:
 *
 *   - missing parts (introduction, objectives, sections, summary, key points, revision questions, exercises, references);
 *   - citation completeness (every reference has a title, licence and credit; Wikipedia ones an address and revision);
 *   - facts with no source (definitions, formulas and tables must cite a passage);
 *   - factual consistency (every number in a cited statement must appear in the passages it cites; a defined term must
 *     appear in its source);
 *   - copying (a statement too close to its source is flagged: lessons must teach in their own words);
 *   - duplicates (a lesson on a topic the app already teaches);
 *   - diagrams refused by their scientific checks, and picture licences.
 *
 * Errors block approval; warnings are for the reviewer to look at.
 */

import type { AcademicPath } from '@/academic/types';
import { classifyLicence } from '@/server/knowledge/licences';
import { lessonTitles } from '@/server/knowledge/lessons-index';
import type { RetrieveResult } from '@/server/knowledge/retrieve';
import { fold, shingles, similarity } from '@/server/knowledge/text';

import type { GeneratedLesson, GenBlock } from './engine';

export interface QualityIssue {
  check: 'missing' | 'citation' | 'unsourced' | 'consistency' | 'copying' | 'duplicate' | 'diagram' | 'licence';
  message: string;
  where?: string;
}

export interface QualityReport {
  ok: boolean;
  /** 0 to 100: 100 minus 15 per error and 4 per warning. */
  score: number;
  errors: QualityIssue[];
  warnings: QualityIssue[];
  stats: { sections: number; blocks: number; cited: number; ownExplanation: number; diagrams: number; figures: number; references: number };
}

/** Numbers worth checking: anything with two or more digits, or a decimal ("1.5", "37", "2,000"). */
function numbersIn(text: string): string[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0].replace(/,(?=\d{3}\b)/g, '').replace(',', '.')).filter((x) => x.replace('.', '').length >= 2);
}

function blockText(b: GenBlock): string {
  switch (b.type) {
    case 'text':
      return b.text;
    case 'definition':
      return `${b.term} ${b.text}`;
    case 'formula':
      return b.lines.join(' ');
    case 'example':
      return `${b.question} ${b.steps.join(' ')} ${b.answer}`;
    case 'table':
      return b.rows.flat().join(' ');
    default:
      return '';
  }
}

export function checkLesson(lesson: GeneratedLesson, found: RetrieveResult, path: AcademicPath): QualityReport {
  const errors: QualityIssue[] = [];
  const warnings: QualityIssue[] = [];
  const passages = new Map(found.passages.map((p) => [p.n, p]));

  // Missing parts.
  if (!lesson.introduction) errors.push({ check: 'missing', message: 'No introduction.' });
  if (lesson.objectives.length < 3) errors.push({ check: 'missing', message: 'Fewer than three learning objectives.' });
  if (lesson.sections.length < 3) errors.push({ check: 'missing', message: 'Fewer than three sections.' });
  if (!lesson.summary) errors.push({ check: 'missing', message: 'No summary.' });
  if (lesson.keyPoints.length < 4) errors.push({ check: 'missing', message: 'Fewer than four key points.' });
  if (lesson.revisionQuestions.length < 4) errors.push({ check: 'missing', message: 'Fewer than four revision questions.' });
  if (lesson.exercises.length < 2) errors.push({ check: 'missing', message: 'Fewer than two practice exercises.' });
  if (lesson.applications.length < 2) warnings.push({ check: 'missing', message: 'Fewer than two practical applications.' });
  if (lesson.references.length === 0) errors.push({ check: 'citation', message: 'The lesson cites no source.' });
  if (!lesson.sections.some((s) => s.blocks.some((b) => b.type === 'example'))) warnings.push({ check: 'missing', message: 'No worked example.' });
  if (!lesson.sections.some((s) => s.blocks.some((b) => b.type === 'check'))) warnings.push({ check: 'missing', message: 'No check question inside the lesson.' });

  // Citation completeness.
  for (const r of lesson.references) {
    if (!r.title || !r.licence || !r.attribution) errors.push({ check: 'citation', message: `Reference [${r.n}] is missing its title, licence or credit.` });
    if ((r.kind === 'wikipedia' || r.kind === 'wikibooks') && (!r.url || !r.revision)) errors.push({ check: 'citation', message: `Reference [${r.n}] (${r.title}) has no address or revision.` });
    if (r.kind === 'openstax' && !r.url) errors.push({ check: 'citation', message: `Reference [${r.n}] (${r.title}) has no address.` });
  }
  if (lesson.references.length === 1 && lesson.references[0].kind === 'wikipedia') warnings.push({ check: 'citation', message: 'Everything rests on a single encyclopaedia article: check it against the syllabus.' });

  // Block by block.
  let cited = 0;
  let own = 0;
  let diagrams = 0;
  let figures = 0;
  let blocks = 0;
  const existing = lessonTitles(path).filter((l) => l.subjectId === lesson.subjectId);
  for (const section of lesson.sections) {
    for (const b of section.blocks) {
      blocks++;
      const where = `${section.heading} › ${b.type}`;
      if (b.type === 'diagram') diagrams++;
      if (b.type === 'figure') {
        figures++;
        if (!classifyLicence(b.licence)) errors.push({ check: 'licence', message: `Picture "${b.caption}" has a licence we may not use (${b.licence}).`, where });
        if (!b.credit) errors.push({ check: 'licence', message: `Picture "${b.caption}" has no credit line.`, where });
        continue;
      }
      if (!('cite' in b)) continue;
      if (b.cite.length) cited++;
      else own++;
      if (b.cite.length === 0 && (b.type === 'definition' || b.type === 'formula' || b.type === 'table')) {
        warnings.push({ check: 'unsourced', message: `A ${b.type} with no source: check it by hand.`, where });
        continue;
      }
      if (b.cite.length === 0) continue;
      const sourceText = b.cite.map((n) => passages.get(n)?.text ?? '').join(' ');
      const folded = fold(sourceText);
      const text = blockText(b);
      // Numbers must come from the cited passages (worked examples compute new numbers, so they are not checked).
      if (b.type !== 'example' && b.type !== 'formula') {
        const sourceNumbers = new Set(numbersIn(sourceText));
        const missing = numbersIn(text).filter((x) => !sourceNumbers.has(x));
        if (missing.length) warnings.push({ check: 'consistency', message: `Figures not found in the cited source: ${missing.slice(0, 5).join(', ')}.`, where });
      }
      if (b.type === 'definition' && !fold(b.term).split(' ').filter((w) => w.length > 3).some((w) => folded.includes(w.slice(0, Math.max(4, w.length - 2))))) {
        errors.push({ check: 'consistency', message: `"${b.term}" does not appear in the source its definition cites.`, where });
      }
      // Copying: a statement this close to its passage was pasted, not taught.
      if (text.length > 120 && similarity(shingles(text), shingles(sourceText)) > 0.35) {
        const sh = shingles(text);
        const src = shingles(sourceText);
        let shared = 0;
        for (const s of sh) if (src.has(s)) shared++;
        if (shared / sh.size > 0.6) errors.push({ check: 'copying', message: 'This passage is copied too closely from its source: rewrite it in teaching words.', where });
      }
    }
  }
  if (cited === 0) errors.push({ check: 'unsourced', message: 'No statement in the lesson cites a source.' });
  for (const d of lesson.refusedDiagrams) warnings.push({ check: 'diagram', message: `Diagram "${d.title}" was refused: ${d.errors.join('; ')}.` });

  // Duplicates of what the app already teaches.
  const title = fold(lesson.title);
  const twin = existing.find((l) => l.title === title || similarity(shingles(l.title, 1), shingles(title, 1)) > 0.8);
  if (twin) warnings.push({ check: 'duplicate', message: `The app already has a lesson "${twin.title}" (${twin.id}) on this.` });

  const score = Math.max(0, 100 - errors.length * 15 - warnings.length * 4);
  return { ok: errors.length === 0, score, errors, warnings, stats: { sections: lesson.sections.length, blocks, cited, ownExplanation: own, diagrams, figures, references: lesson.references.length } };
}
