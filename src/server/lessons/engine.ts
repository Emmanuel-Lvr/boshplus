/**
 * The lesson engine: writes a complete, sourced lesson on a syllabus topic.
 *
 *   1. asks the knowledge service for material (the app's own lessons, Wikipedia passages, Wikidata facts, pictures);
 *   2. asks the AI to TRANSFORM that material into a lesson for the student's level (not to copy it), in a fixed JSON shape,
 *      marking every fact with the numbers of the passages it came from and every explanation of its own as such;
 *   3. draws the diagrams the AI described (diagrams/), refusing any that fail their scientific checks;
 *   4. attaches the openly licensed pictures that came with the passages, with their credits;
 *   5. runs the quality checks (quality.ts) and keeps the lesson, with every version, for the owner's review.
 *
 * Nothing is shown to students until the owner approves it; approved lessons are exported into the app's bundled courses
 * (scripts/knowledge/export-lessons.mjs), so they work offline like every other lesson.
 */

import type { AcademicPath } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { draw, DIAGRAM_GUIDE, type DiagramSpec } from '@/server/diagrams';
import { enrichTopic, type EnrichResult } from '@/server/knowledge/live';
import { retrieve, type Media, type Passage, type RetrieveRequest, type RetrieveResult } from '@/server/knowledge/retrieve';
import { referenceBlock } from '@/server/knowledge/context';
import { sha256 } from '@/server/knowledge/text';
import { keyWords } from '@/server/knowledge/wiki';
import { dbConfigFromEnv, type DbConfig } from '@/server/supabase';
import { getProgramme } from '@/server/programmes';
import { generateReply, pickProvider, type Provider } from '@/server/tutor-providers';

import { checkLesson, type QualityReport } from './quality';

/** Where a piece of a lesson came from: a numbered source, or BoshPlus's own explanation. */
export interface Origin {
  /** Source numbers ([n]) the statement rests on. Empty = our own explanation. */
  cite: number[];
}

export type GenBlock =
  | ({ type: 'text'; text: string } & Origin)
  | ({ type: 'definition'; term: string; text: string } & Origin)
  | ({ type: 'formula'; title: string; lines: string[] } & Origin)
  | ({ type: 'example'; title: string; question: string; steps: string[]; answer: string } & Origin)
  | ({ type: 'table'; title: string; columns: string[]; rows: string[][] } & Origin)
  | ({ type: 'diagram'; title: string; spec: DiagramSpec; svg?: string; hash?: string } & Origin)
  | { type: 'figure'; mediaId: number; caption: string; url: string; width: number; height: number; credit: string; licence: string; sourceUrl: string }
  | { type: 'check'; prompt: string; options: string[]; correct: number; right: string; wrong: string };

export interface Reference {
  n: number;
  kind: Passage['citation']['kind'];
  title: string;
  url: string | null;
  licence: string;
  licenceUrl: string | null;
  attribution: string;
  revision?: string | null;
}

export interface GeneratedLesson {
  title: string;
  subjectId: string;
  subject: string;
  topic: string;
  level: string;
  lang: 'en' | 'fr';
  minutes: number;
  introduction: string;
  objectives: string[];
  prerequisites: string[];
  sections: { heading: string; blocks: GenBlock[] }[];
  applications: string[];
  summary: string;
  keyPoints: string[];
  revisionQuestions: { question: string; answer: string; cite: number[] }[];
  exercises: { question: string; steps: string[]; answer: string }[];
  references: Reference[];
  /** Diagrams the AI described that failed their checks, with the reasons (kept for the reviewer, never shown). */
  refusedDiagrams: { title: string; errors: string[] }[];
  /** The syllabus unit the lesson belongs to and its place in it, when it was written from a plan (lessons/plan.ts). */
  unit?: string;
  order?: number;
}

export interface LessonRequest {
  subjectId: string;
  topic: string;
  path: AcademicPath;
  lang: 'en' | 'fr';
  /** Extra guidance, e.g. the syllabus hint for the topic. */
  hint?: string;
  /** The syllabus unit and the lesson's place in it (from a plan), kept with the lesson for the export. */
  unit?: string;
  order?: number;
  /**
   * Look the topic up in the open sources (Wikipedia, Simple English Wikipedia, Wikibooks, Wikidata, Commons) when the
   * knowledge store has too little on it. On by default; off, the engine only uses what the store already holds.
   */
  live?: boolean;
}

export interface LessonResult {
  lesson: GeneratedLesson;
  quality: QualityReport;
  sources: Reference[];
  hash: string;
  /** What the live lookup added to the store for this lesson, when one was needed. */
  fetched?: EnrichResult;
}

/** Fewest store passages a topic needs before the engine writes without looking anything up. */
const ENOUGH_PASSAGES = 4;

/**
 * Whether what the store gave is really about the topic: enough passages from the store, and at least one article whose
 * title or heading holds a word of the topic (a search for "osmosis" that only found "Water" does not count).
 */
export function storeCovers(found: RetrieveResult, topic: string): boolean {
  const fromStore = found.passages.filter((p) => p.citation.kind !== 'boshplus-lesson');
  if (fromStore.length < ENOUGH_PASSAGES) return false;
  const want = new Set(keyWords(topic.replace(/\((lower|upper) sixth\)/gi, '')));
  if (want.size === 0) return true;
  return fromStore.some((p) => keyWords(p.heading).some((w) => want.has(w)));
}

export class LessonEngineError extends Error {
  constructor(
    readonly code: 'no_material' | 'bad_output' | 'unknown_subject' | 'ai',
    message: string,
  ) {
    super(message);
  }
}

const LEVEL_NAME: Record<AcademicPath, string> = { GCE_OL: 'GCE Ordinary Level (ages 14 to 16)', GCE_AL: 'GCE Advanced Level (ages 16 to 19)', HND: 'Higher National Diploma (first years of higher education)', BTS: "Brevet de Technicien Supérieur (first years of higher education)" };

const SHAPE = `{
 "title": string, "minutes": number (reading time, 6 to 20),
 "introduction": string (2 to 4 sentences, why the topic matters),
 "objectives": string[] (3 to 6, "By the end you can ..."),
 "prerequisites": string[] (0 to 4 things the student should already know),
 "sections": [ { "heading": string, "blocks": Block[] } ] (3 to 6 sections, in teaching order),
 "applications": string[] (2 to 5 practical uses, with Cameroonian or African examples where natural),
 "summary": string (one paragraph),
 "keyPoints": string[] (4 to 8 short points to remember),
 "revisionQuestions": [ { "question": string, "answer": string, "cite": number[] } ] (4 to 6),
 "exercises": [ { "question": string, "steps": string[], "answer": string } ] (2 to 4, worked, exam style)
}
Block is one of:
 {"type":"text","text":string,"cite":number[]}
 {"type":"definition","term":string,"text":string,"cite":number[]}
 {"type":"formula","title":string,"lines":string[],"cite":number[]}
 {"type":"example","title":string,"question":string,"steps":string[],"answer":string,"cite":number[]}
 {"type":"table","title":string,"columns":string[],"rows":string[][],"cite":number[]}   (2 to 5 columns, at most 10 rows)
 {"type":"diagram","title":string,"spec":DiagramSpec,"cite":number[]}   (only the kinds below)
 {"type":"figure","mediaId":number,"caption":string}   (only a picture id from the PICTURES list)
 {"type":"check","prompt":string,"options":string[] (3 or 4),"correct":number (0-based),"right":string,"wrong":string}`;

function systemPrompt(req: LessonRequest, subject: string, level: string, media: Media[]): string {
  const pictures = media.length ? `PICTURES you may place with a "figure" block (openly licensed, credited automatically):\n${media.map((m) => `- id ${m.id}: ${m.title}${m.description ? ` (${m.description.slice(0, 200)})` : ''}`).join('\n')}` : 'PICTURES: none available; do not use "figure" blocks.';
  return `You are the lesson writer of BoshPlus, an exam-preparation app for students in Cameroon. Write ONE lesson as JSON.

Subject: ${subject}.${req.unit ? ` Course: ${req.unit}.` : ''} Level: ${level}. Topic: ${req.topic}.${req.hint ? ` The syllabus describes it as: ${req.hint}.` : ''}
Language: ${req.lang === 'fr' ? 'French (clear French for an exam student; French subject terms)' : 'English (British spelling)'}.

How to write it:
- TRANSFORM the reference material into a lesson: reorganise, simplify and explain it for this level. Never copy sentences from it; never paste long stretches.
- Every factual statement (definition, figure, date, name, process step) must come from the reference material and carry its passage numbers in "cite". Text that is only your explanation, analogy or encouragement has "cite": [].
- Never invent facts, figures, structures, quotations or sources. If the material does not cover something the topic needs, leave it out rather than guess.
- Put maths in plain Unicode (x², √, π, ≤), never LaTeX. No emoji. Use **bold** for key terms.
- Teach in steps: what it is, how it works, a worked example, a check question, then the next idea.
- Use a "diagram" block where a diagram genuinely helps and is one of the kinds below; use a "figure" for living structures (cells, organs, DNA) only when a matching picture is listed.

${DIAGRAM_GUIDE}

${pictures}

Return ONLY this JSON:
${SHAPE}`;
}

const isStr = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const strs = (v: unknown, max = 600, limit = 12): string[] => (Array.isArray(v) ? v.filter((x): x is string => isStr(x, max)).slice(0, limit).map((x) => x.trim()) : []);
const cites = (v: unknown, valid: Set<number>): number[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && valid.has(x)))] : []);

/** Reads the AI's JSON into a lesson, keeping only well-formed parts. Diagrams are drawn (or refused) here. */
export function parseLesson(raw: string, req: LessonRequest, subject: string, level: string, found: RetrieveResult): GeneratedLesson {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as Record<string, unknown>;
  } catch {
    throw new LessonEngineError('bad_output', 'The lesson writer did not return valid JSON.');
  }
  const valid = new Set(found.passages.map((p) => p.n));
  const mediaById = new Map(found.media.map((m) => [m.id, m]));
  const refusedDiagrams: GeneratedLesson['refusedDiagrams'] = [];
  const block = (b: Record<string, unknown>): GenBlock | null => {
    const cite = cites(b.cite, valid);
    switch (b.type) {
      case 'text':
        return isStr(b.text) ? { type: 'text', text: b.text.trim(), cite } : null;
      case 'definition':
        return isStr(b.term, 120) && isStr(b.text) ? { type: 'definition', term: b.term.trim(), text: b.text.trim(), cite } : null;
      case 'formula': {
        const lines = strs(b.lines, 200, 8);
        return isStr(b.title, 120) && lines.length ? { type: 'formula', title: b.title.trim(), lines, cite } : null;
      }
      case 'example': {
        const steps = strs(b.steps, 400, 10);
        return isStr(b.title, 120) && isStr(b.question) && steps.length && isStr(b.answer, 600) ? { type: 'example', title: b.title.trim(), question: b.question.trim(), steps, answer: b.answer.trim(), cite } : null;
      }
      case 'table': {
        const columns = strs(b.columns, 60, 5);
        const rows = Array.isArray(b.rows) ? b.rows.filter((r): r is string[] => Array.isArray(r) && r.length === columns.length && r.every((c) => typeof c === 'string' && c.length <= 200)).slice(0, 10) : [];
        return isStr(b.title, 120) && columns.length >= 2 && rows.length ? { type: 'table', title: b.title.trim(), columns, rows, cite } : null;
      }
      case 'diagram': {
        const result = draw({ ...(b.spec as object), title: (b.spec as { title?: string })?.title ?? b.title });
        if (!result.ok) {
          refusedDiagrams.push({ title: String(b.title ?? '').slice(0, 120), errors: result.errors });
          return null;
        }
        return { type: 'diagram', title: String(b.title ?? result.spec.title).slice(0, 120), spec: result.spec, svg: result.svg, hash: result.hash, cite };
      }
      case 'figure': {
        const m = mediaById.get(Number(b.mediaId));
        if (!m) return null;
        return { type: 'figure', mediaId: m.id, caption: isStr(b.caption, 300) ? b.caption.trim() : m.title, url: m.url, width: m.width, height: m.height, credit: m.attribution, licence: m.licence, sourceUrl: m.sourceUrl };
      }
      case 'check': {
        const options = strs(b.options, 200, 4);
        const correct = Number(b.correct);
        return isStr(b.prompt, 600) && options.length >= 3 && Number.isInteger(correct) && correct >= 0 && correct < options.length && isStr(b.right, 400) && isStr(b.wrong, 400)
          ? { type: 'check', prompt: b.prompt.trim(), options, correct, right: b.right.trim(), wrong: b.wrong.trim() }
          : null;
      }
      default:
        return null;
    }
  };
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 8)
    .map((s: Record<string, unknown>) => ({ heading: isStr(s?.heading, 160) ? s.heading.trim() : '', blocks: (Array.isArray(s?.blocks) ? s.blocks : []).slice(0, 14).map((b: unknown) => (b && typeof b === 'object' ? block(b as Record<string, unknown>) : null)).filter((b): b is GenBlock => !!b) }))
    .filter((s) => s.heading && s.blocks.length);

  // Only the sources the lesson actually cites are listed as its references.
  const used = new Set<number>();
  for (const s of sections) for (const b of s.blocks) if ('cite' in b) b.cite.forEach((c) => used.add(c));
  const revisionQuestions = (Array.isArray(data.revisionQuestions) ? data.revisionQuestions : [])
    .filter((q: Record<string, unknown>) => isStr(q?.question, 600) && isStr(q?.answer, 1200))
    .slice(0, 8)
    .map((q: Record<string, unknown>) => ({ question: String(q.question).trim(), answer: String(q.answer).trim(), cite: cites(q.cite, valid) }));
  revisionQuestions.forEach((q) => q.cite.forEach((c) => used.add(c)));
  const references: Reference[] = found.passages
    .filter((p) => used.has(p.n))
    .map((p) => ({ n: p.n, kind: p.citation.kind, title: p.citation.title, url: p.citation.url, licence: p.citation.licence, licenceUrl: p.citation.licenceUrl, attribution: p.citation.attribution, revision: p.citation.revision ?? null }));

  const minutes = Number(data.minutes);
  return {
    title: isStr(data.title, 160) ? data.title.trim() : req.topic,
    subjectId: req.subjectId,
    subject,
    topic: req.topic,
    level,
    lang: req.lang,
    minutes: Number.isFinite(minutes) ? Math.min(Math.max(Math.round(minutes), 4), 25) : 10,
    introduction: isStr(data.introduction, 1500) ? data.introduction.trim() : '',
    objectives: strs(data.objectives, 300, 6),
    prerequisites: strs(data.prerequisites, 300, 4),
    sections,
    applications: strs(data.applications, 400, 5),
    summary: isStr(data.summary, 2000) ? data.summary.trim() : '',
    keyPoints: strs(data.keyPoints, 300, 8),
    revisionQuestions,
    exercises: (Array.isArray(data.exercises) ? data.exercises : [])
      .filter((e: Record<string, unknown>) => isStr(e?.question, 800) && isStr(e?.answer, 800))
      .slice(0, 4)
      .map((e: Record<string, unknown>) => ({ question: String(e.question).trim(), steps: strs(e.steps, 400, 10), answer: String(e.answer).trim() })),
    references,
    refusedDiagrams,
  };
}

/** Writes, checks and returns one lesson. Does not store it (see `storeLesson`). */
export async function generateLesson(req: LessonRequest, provider: Provider = pickProvider(), config: DbConfig | null = dbConfigFromEnv()): Promise<LessonResult> {
  // A GCE subject, or an HND/BTS programme (the course is in `unit`, the chapter in `topic`).
  const programme = getProgramme(req.subjectId);
  const subjectInfo = getSubject(req.subjectId) ?? (programme && programme.path === req.path ? { name: programme.title } : undefined);
  if (!subjectInfo) throw new LessonEngineError('unknown_subject', 'Unknown subject.');
  const level = LEVEL_NAME[req.path];
  const ask: RetrieveRequest = { query: `${req.topic}${req.hint ? ` ${req.hint}` : ''}`.slice(0, 480), lang: req.lang, path: req.path, subjects: [req.subjectId], focus: req.subjectId, caller: 'lesson', limit: 12 };
  let found = await retrieve(ask, config);
  // Too little on this topic in the store: look it up in the open sources now, save it, and search again.
  let fetched: EnrichResult | undefined;
  if (req.live !== false && config && !storeCovers(found, req.topic)) {
    fetched = await enrichTopic({ subjectId: req.subjectId, topic: req.topic, hint: req.hint, lang: req.lang, path: req.path }, config).catch(() => undefined);
    if (fetched && fetched.documents.length > 0) found = await retrieve({ ...ask, fresh: true }, config);
  }
  if (found.passages.length < 2) {
    throw new LessonEngineError('no_material', fetched ? `No usable source was found for "${req.topic}". Try a more precise topic name.` : 'Not enough reference material for this topic yet.');
  }

  const system = systemPrompt(req, subjectInfo.name, level, found.media);
  const reference = referenceBlock(found, 14000);
  let raw: string;
  try {
    raw = await generateReply(provider, system, [{ role: 'user', content: `${reference}\n\nWrite the lesson on "${req.topic}" now, as JSON only.` }], { json: true, maxTokens: 8192, timeoutMs: 90_000 });
  } catch (error) {
    throw new LessonEngineError('ai', error instanceof Error ? error.message : 'The lesson writer is unavailable.');
  }
  const lesson = parseLesson(raw, req, subjectInfo.name, level, found);
  if (req.unit) lesson.unit = req.unit.slice(0, 120);
  if (Number.isInteger(req.order)) lesson.order = req.order;
  const quality = checkLesson(lesson, found, req.path);
  const hash = sha256(JSON.stringify(lesson));
  return { lesson, quality, sources: lesson.references, hash, ...(fetched ? { fetched } : {}) };
}
