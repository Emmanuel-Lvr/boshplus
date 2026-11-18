/**
 * The knowledge service: one place that Ollie, the lesson engine, notes and search ask for material.
 *
 *   1. works out the subject and intent of the question (intent.ts, no AI call);
 *   2. searches the app's own lessons (BoshPlus's writing, first choice);
 *   3. searches the knowledge store in our database (Wikipedia passages in the student's language, Wikidata facts);
 *   4. finds the pictures that go with those articles;
 *   5. ranks everything together, drops near-duplicates, numbers the sources and keeps each one's credit line;
 *   6. remembers the answer for a while, so the same question is not searched twice.
 *
 * Nothing here calls an outside service while a student waits: the outside knowledge was downloaded beforehand
 * (scripts/knowledge). When the database is not configured or does not answer, the app's own lessons are still returned.
 */

import type { AcademicPath } from '@/academic/types';
import { dbConfigFromEnv, rpc, type DbConfig } from '@/server/supabase';

import { detectIntent, detectSubject, subjectsForQuestion, type Intent, type SubjectKind } from './intent';
import { searchLessons } from './lessons-index';
import { shingles, similarity } from './text';

export type SourceKind = 'boshplus-lesson' | 'wikipedia' | 'wikidata' | 'wikibooks' | 'openstax' | 'owner';

/** A stored article's kind of source, for its credit (kb_documents.source). */
const STORED_KIND: Record<string, SourceKind> = { wikipedia: 'wikipedia', wikibooks: 'wikibooks', openstax: 'openstax', owner: 'owner' };

/** How to credit a source, everything a student needs to find it again without leaving the app. */
export interface Citation {
  kind: SourceKind;
  title: string;
  /** The page address, kept for the credit line. The app never needs to open it to read the passage. */
  url: string | null;
  licence: string;
  licenceUrl: string | null;
  attribution: string;
  revision?: string | null;
  lessonId?: string;
}

export interface Passage {
  /** 1-based number used in answers as [n]. */
  n: number;
  id: string;
  heading: string;
  text: string;
  score: number;
  citation: Citation;
  documentId?: number;
  qid?: string | null;
}

export interface Media {
  id: number;
  title: string;
  url: string;
  width: number;
  height: number;
  description: string;
  licence: string;
  licenceUrl: string | null;
  attribution: string;
  sourceUrl: string;
}

export interface Fact {
  qid: string;
  label: string;
  description: string;
  claims: { property: string; value: string }[];
}

export interface RetrieveRequest {
  query: string;
  lang: 'en' | 'fr';
  path: AcademicPath;
  /** The student's subjects (catalogue ids). */
  subjects?: readonly string[];
  /** The subject the student is working on right now. */
  focus?: string;
  /** Who is asking, for the limits below. */
  caller?: 'tutor' | 'lesson' | 'notes' | 'search';
  limit?: number;
  withMedia?: boolean;
  /** Skips the 10-minute cache: the store has just been given new material (the lesson engine after a live lookup). */
  fresh?: boolean;
}

export interface RetrieveResult {
  query: string;
  lang: 'en' | 'fr';
  subject: SubjectKind | null;
  intent: Intent;
  passages: Passage[];
  media: Media[];
  facts: Fact[];
  /** False when only the app's own lessons could be searched (database missing or down). */
  storeReached: boolean;
  cached: boolean;
}

interface KbRow {
  chunkId: number;
  documentId: number;
  source: string;
  title: string;
  heading: string;
  body: string;
  /** Null for the owner's uploaded documents (no public address). */
  url: string | null;
  revision: string | null;
  licence: string;
  licenceUrl: string | null;
  attribution: string;
  qid: string | null;
  rank: number;
}

interface MediaRow {
  id: number;
  fileTitle: string;
  storagePath: string;
  sourceUrl: string;
  width: number;
  height: number;
  licence: string;
  licenceUrl: string | null;
  attribution: string;
  description: string;
}

interface FactRow {
  qid: string;
  label_en: string;
  label_fr: string;
  description_en: string;
  description_fr: string;
  claims: { label?: string; value?: string; value_fr?: string }[];
}

/* ------------------------------------------------------------------ cache */

const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 300;
const cache = new Map<string, { at: number; value: RetrieveResult }>();
const inflight = new Map<string, Promise<RetrieveResult>>();

/** For tests. */
export function resetKnowledgeCache(): void {
  cache.clear();
  inflight.clear();
}

const keyOf = (r: RetrieveRequest, subjects: string[]) =>
  JSON.stringify([r.query.trim().toLowerCase().replace(/\s+/g, ' '), r.lang, r.path, subjects.slice().sort(), r.limit ?? 6, r.withMedia !== false, r.caller ?? 'tutor']);

/** The public address of a stored picture (the `kb-media` bucket is public: the pictures are openly licensed). */
export function mediaUrl(storagePath: string, config: DbConfig | null = dbConfigFromEnv()): string | null {
  if (!config) return null;
  return `${config.url}/storage/v1/object/public/kb-media/${storagePath.split('/').map(encodeURIComponent).join('/')}`;
}

/* ------------------------------------------------------------------ retrieval */

const LIMITS = { tutor: 6, lesson: 12, notes: 8, search: 10 } as const;

/** Finds, ranks and credits the material for a question. Never throws: on trouble it returns what it could find. */
export async function retrieve(request: RetrieveRequest, config: DbConfig | null = dbConfigFromEnv()): Promise<RetrieveResult> {
  const query = request.query.trim().slice(0, 500);
  const studentSubjects = request.subjects ?? [];
  const subjects = subjectsForQuestion(query, studentSubjects, request.focus);
  const key = keyOf({ ...request, query }, subjects);
  const hit = request.fresh ? undefined : cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return { ...hit.value, cached: true };
  const running = inflight.get(key);
  if (running) return running;
  const work = run({ ...request, query }, subjects, config).finally(() => inflight.delete(key));
  inflight.set(key, work);
  const value = await work;
  if (value.storeReached || !config) {
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    cache.set(key, { at: Date.now(), value });
  }
  return value;
}

async function run(request: RetrieveRequest, subjects: string[], config: DbConfig | null): Promise<RetrieveResult> {
  const { query, lang, path } = request;
  const limit = Math.min(Math.max(request.limit ?? LIMITS[request.caller ?? 'tutor'], 1), 20);
  const subject = detectSubject(query);
  const intent = detectIntent(query);
  const empty: RetrieveResult = { query, lang, subject, intent, passages: [], media: [], facts: [], storeReached: false, cached: false };
  if (!query) return empty;

  // 1. The app's own lessons (always available, no network).
  const lessons = searchLessons(query, path, subjects, 3);

  // 2. The knowledge store, in the student's language. A subject filter that finds nothing is retried without it.
  let rows: KbRow[] = [];
  let storeReached = false;
  if (config) {
    try {
      rows = await rpc<KbRow[]>('kb_search', { p_query: query, p_lang: lang, p_subjects: subjects.length ? subjects : null, p_limit: limit + 4 }, config, 4000);
      if (rows.length === 0 && subjects.length) rows = await rpc<KbRow[]>('kb_search', { p_query: query, p_lang: lang, p_subjects: null, p_limit: limit + 4 }, config, 4000);
      storeReached = true;
    } catch {
      // The store is down: the student still gets the app's lessons.
    }
  }

  // 3. Rank together. The app's own lesson wins a tie: it is written for this syllabus.
  type Candidate = Omit<Passage, 'n'> & { sh: Set<string> };
  const candidates: Candidate[] = [
    ...lessons.map((l) => ({
      id: `lesson:${l.lessonId}`,
      heading: `${l.title} (${l.unit})`,
      text: l.text.slice(0, 1800),
      score: (l.score / (l.score + 3)) * 1.2,
      citation: { kind: 'boshplus-lesson' as const, title: l.title, url: null, licence: 'BoshPlus', licenceUrl: null, attribution: lang === 'fr' ? `Leçon BoshPlus : ${l.title}` : `BoshPlus lesson: ${l.title}`, lessonId: l.lessonId },
      sh: shingles(l.text),
    })),
    ...rows.map((r) => ({
      id: `kb:${r.chunkId}`,
      heading: r.heading && r.heading !== r.title ? `${r.title} › ${r.heading}` : r.title,
      text: r.body,
      // ts_rank_cd(…, 32) gives about 0.01 (weak) to 0.06 (strong): brought onto the lessons' 0–1 scale.
      score: Math.min(1, (Number(r.rank) || 0) * 15),
      documentId: r.documentId,
      qid: r.qid,
      citation: { kind: STORED_KIND[r.source] ?? ('wikipedia' as SourceKind), title: r.title, url: r.url ?? null, licence: r.licence, licenceUrl: r.licenceUrl ?? null, attribution: r.attribution, revision: r.revision },
      sh: shingles(r.body),
    })),
  ].sort((a, b) => b.score - a.score);

  // 4. Near-duplicates (the same paragraph in two articles, or a lesson that retells an article) are kept once.
  const kept: Candidate[] = [];
  for (const c of candidates) {
    if (kept.some((k) => similarity(k.sh, c.sh) > 0.55)) continue;
    kept.push(c);
    if (kept.length >= limit) break;
  }
  const passages: Passage[] = kept.map(({ sh: _sh, ...p }, i) => ({ ...p, n: i + 1 }));

  // 5. Pictures and facts for the articles we kept.
  let media: Media[] = [];
  let facts: Fact[] = [];
  if (config && storeReached) {
    const docIds = [...new Set(passages.map((p) => p.documentId).filter((id): id is number => typeof id === 'number'))].slice(0, 4);
    const qids = [...new Set(passages.map((p) => p.qid).filter((q): q is string => !!q))].slice(0, 4);
    const [m, f] = await Promise.all([
      request.withMedia === false || docIds.length === 0 ? Promise.resolve([] as MediaRow[]) : rpc<MediaRow[]>('kb_media_for', { p_document_ids: docIds, p_query: null, p_lang: lang, p_limit: 4 }, config, 3000).catch(() => [] as MediaRow[]),
      qids.length === 0 ? Promise.resolve([] as FactRow[]) : rpc<FactRow[]>('kb_facts_for', { p_qids: qids }, config, 3000).catch(() => [] as FactRow[]),
    ]);
    media = m.flatMap((row) => {
      const url = mediaUrl(row.storagePath, config);
      return url ? [{ id: row.id, title: row.fileTitle.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''), url, width: row.width, height: row.height, description: row.description, licence: row.licence, licenceUrl: row.licenceUrl, attribution: row.attribution, sourceUrl: row.sourceUrl }] : [];
    });
    facts = f.map((row) => ({
      qid: row.qid,
      label: (lang === 'fr' ? row.label_fr : row.label_en) || row.label_en || row.label_fr,
      description: (lang === 'fr' ? row.description_fr : row.description_en) || row.description_en,
      claims: (row.claims ?? []).filter((c) => c.label && (c.value || c.value_fr)).slice(0, 8).map((c) => ({ property: String(c.label), value: String((lang === 'fr' && c.value_fr) || c.value) })),
    }));
  }

  return { query, lang, subject, intent, passages, media, facts, storeReached, cached: false };
}
