/**
 * Fills the knowledge store for one syllabus topic, on demand, from the open sources in wiki.ts. The lesson engine calls
 * this when the store has too little on a topic, so a lesson can be written on any syllabus topic without a download
 * first (scripts/knowledge/ingest.mjs is still the way to fill the store in bulk).
 *
 * For a topic it looks up, politely and with a time budget:
 *   1. the best English Wikipedia article for the topic and up to three of its syllabus sub-points;
 *   2. the French article on the same subject (Wikipedia's language link), for lessons in French;
 *   3. the Simple English Wikipedia article, for O Level (the same ideas in plainer words);
 *   4. a Wikibooks chapter on the topic (open textbooks), for lessons in English;
 *   5. matching sections of the OpenStax textbooks that are CC BY (Physics, Statistics), for lessons in English;
 *   6. the Wikidata facts of every article found;
 *   7. up to four Commons pictures, licence checked file by file, copied into our own Storage.
 *
 * Everything is saved with kb_upsert_* exactly as the bulk loader saves it, with its credit line, so the knowledge
 * service, Ollie and the lesson engine all find it afterwards. Nothing is shown to students from here.
 */

import type { AcademicPath } from '@/academic/types';
import { rpc, type DbConfig } from '@/server/supabase';

import { fold } from './text';
import { booksFor, bookSections, matchSections, readSection } from './openstax';
import { commonsPictures, disciplineOf, keyWords, pickArticle, readPage, toStoreDocument, UNSUITABLE, wikiBytes, wikidataFacts, type StoreDocument, type WikiPage } from './wiki';

export interface EnrichRequest {
  subjectId: string;
  topic: string;
  /** The syllabus wording for the topic ("types and uses of microscopes, wet mounts, magnification..."). */
  hint?: string;
  lang: 'en' | 'fr';
  path: AcademicPath;
}

export interface EnrichResult {
  /** What was saved, by site and title. `changed` is false when the store already had that exact text. */
  documents: { site: string; title: string; changed: boolean }[];
  facts: number;
  pictures: number;
  /** Phrases no article was close enough to (a wrong article is worse than none). */
  notFound: string[];
  /** True when the time budget ran out before everything was looked up. */
  partial: boolean;
}

const MAX_ARTICLES = 4;
const MAX_PICTURES = 4;
/** The engine waits for this at most; what was found by then is kept. */
const BUDGET_MS = 45_000;

/** Words in a syllabus hint that name nothing an encyclopaedia covers on its own. */
const GENERIC = /^(uses?|types?|importance|examples?|properties|structure|functions?|kinds?|methods?|rules?|definitions?|introduction|basic|simple|others?|etc|characteristics|classification|factors|applications?|advantages|disadvantages|sources|features|limitations|stages|process|processes|components|terms|concepts|parts|effects|causes|measures|problems)$/i;

/** The topic and up to `max` distinct sub-points of its hint ("light vs electron microscope, wet mounts" -> two phrases). */
export function topicPhrases(topic: string, hint = '', max = 4): string[] {
  const clean = (s: string) =>
    s
      .replace(/\((lower|upper) sixth\)/gi, '')
      .replace(/\(.*?\)/g, ' ')
      .replace(/[()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[\s.:-]+|[\s.:-]+$/g, '');
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (p: string) => {
    const c = clean(p);
    const key = fold(c);
    if (c.length < 3 || c.length > 80 || GENERIC.test(c) || seen.has(key) || keyWords(c).length === 0) return;
    seen.add(key);
    out.push(c);
  };
  add(topic);
  // Split on commas and semicolons only: "light vs electron microscope" stays one phrase (its words find "Electron
  // microscope"); splitting on "vs" or "and" would leave a bare "light" that finds the article on light itself.
  for (const part of hint.replace(/\bvs\.?\s/gi, ' ').split(/[,;:]/)) {
    if (out.length >= max) break;
    add(part);
  }
  return out.slice(0, max);
}

/** Uploads a picture to the public `kb-media` bucket (made by migration 0027), replacing any copy already there. */
async function uploadPicture(config: DbConfig, storagePath: string, bytes: Uint8Array, mime: string): Promise<void> {
  const headers: Record<string, string> = { apikey: config.key, 'content-type': mime, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' };
  if (config.key.startsWith('eyJ')) headers.authorization = `Bearer ${config.key}`;
  const path = storagePath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${config.url}/storage/v1/object/kb-media/${path}`, { method: 'POST', headers, body: bytes as BufferSource, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`picture upload failed (${res.status})`);
}

/** Looks a topic up in the open sources and saves what it finds into the knowledge store. Never throws for one bad source. */
export async function enrichTopic(req: EnrichRequest, config: DbConfig, budgetMs = BUDGET_MS): Promise<EnrichResult> {
  const started = Date.now();
  const late = () => Date.now() - started > budgetMs;
  const result: EnrichResult = { documents: [], facts: 0, pictures: 0, notFound: [], partial: false };
  const topic = req.topic.replace(/\((lower|upper) sixth\)/gi, '').trim();
  const ctx = { subjectId: req.subjectId, topic };

  // 1. English Wikipedia: the topic, then its sub-points, until enough distinct articles are found.
  const english: WikiPage[] = [];
  for (const phrase of topicPhrases(req.topic, req.hint)) {
    if (english.length >= MAX_ARTICLES || late()) break;
    try {
      // The topic itself is trusted; its sub-points must be about the topic's field.
      const title = await pickArticle('en.wikipedia.org', phrase, { ...ctx, needsField: fold(phrase) !== fold(topic) });
      if (!title) {
        result.notFound.push(phrase);
        continue;
      }
      if (english.some((p) => p.title === title)) continue;
      const page = await readPage('en.wikipedia.org', title);
      if (page && !english.some((p) => p.pageid === page.pageid)) english.push(page);
    } catch {
      result.notFound.push(phrase);
    }
  }

  const pages: WikiPage[] = [...english];
  // 2. The French twins, for a lesson in French.
  if (req.lang === 'fr') {
    for (const p of english) {
      if (!p.frTitle || late()) continue;
      const fr = await readPage('fr.wikipedia.org', p.frTitle).catch(() => null);
      if (fr) pages.push(fr);
    }
  }
  // 3. Simple English, for O Level: the same title usually exists; otherwise the closest match.
  if (req.lang === 'en' && req.path === 'GCE_OL') {
    for (const p of english.slice(0, 2)) {
      if (late()) break;
      const simple = (await readPage('simple.wikipedia.org', p.title, 300).catch(() => null)) ?? (await pickArticle('simple.wikipedia.org', p.title, ctx).then((t) => (t ? readPage('simple.wikipedia.org', t, 300) : null)).catch(() => null));
      if (simple) pages.push(simple);
    }
  }
  // 4. A Wikibooks chapter on the topic (English only: French Wikibooks has too little school science).
  if (req.lang === 'en' && !late()) {
    const title = await pickArticle('en.wikibooks.org', topic, ctx).catch(() => null);
    const book = title ? await readPage('en.wikibooks.org', title, 600).catch(() => null) : null;
    if (book && !UNSUITABLE.test(book.extract.slice(0, 4000))) pages.push(book);
  }

  // 5. OpenStax textbook sections (CC BY books only, licence checked as each book is read), for lessons in English.
  const textbook: StoreDocument[] = [];
  if (req.lang === 'en' && !late()) {
    for (const book of booksFor(disciplineOf(req.subjectId), req.path)) {
      try {
        const sections = matchSections(await bookSections(book), topicPhrases(req.topic, req.hint));
        for (const section of sections) {
          if (late()) break;
          const record = await readSection(section, req.subjectId, req.topic);
          if (record) textbook.push(record);
        }
      } catch {
        // OpenStax not answering: the lesson is written from the other sources.
      }
    }
  }

  // Save the articles.
  const ids = new Map<WikiPage, number>();
  const save = async (record: StoreDocument, site: string, title: string) => {
    try {
      const out = await rpc<{ id: number; changed: boolean }>('kb_upsert_document', { p_doc: record.doc, p_chunks: record.chunks }, config, 15_000);
      result.documents.push({ site, title, changed: out.changed });
      return out.id;
    } catch {
      // One article that will not save does not stop the others.
      return null;
    }
  };
  for (const page of pages) {
    const record: StoreDocument | null = toStoreDocument(page, req.subjectId, req.topic);
    if (!record) continue;
    const id = await save(record, page.site, page.title);
    if (id !== null) ids.set(page, id);
  }
  for (const record of textbook) await save(record, 'openstax.org', record.doc.title);

  // 6. Wikidata facts for everything saved.
  if (!late()) {
    const qids = [...ids.keys()].map((p) => p.qid).filter((q): q is string => !!q);
    const facts = await wikidataFacts(qids).catch(() => []);
    for (const f of facts) {
      const ok = await rpc<boolean>('kb_upsert_fact', { p_fact: f }, config, 10_000).catch(() => false);
      if (ok) result.facts++;
    }
  }

  // 7. Pictures from the English Wikipedia articles: licence checked, copied into our Storage, linked to their article.
  const wanted: { title: string; lead: boolean; page: WikiPage }[] = [];
  for (const page of english) for (const pic of page.pictures) if (ids.has(page) && !wanted.some((w) => w.title === pic.title)) wanted.push({ ...pic, page });
  if (wanted.length && !late()) {
    const usable = await commonsPictures(wanted.map((w) => w.title), req.subjectId).catch(() => []);
    for (const pic of usable) {
      if (result.pictures >= MAX_PICTURES || late()) break;
      const same = (a: string) => a.replace(/_/g, ' ').toLowerCase();
      const link = wanted.find((w) => same(w.title) === same(pic.file_title));
      if (!link) continue;
      try {
        const bytes = await wikiBytes(pic.thumbUrl);
        await uploadPicture(config, pic.storage_path, bytes, pic.mime);
        const { thumbUrl: _thumb, ...row } = pic;
        await rpc<number>('kb_upsert_media', { p_media: row, p_document_id: ids.get(link.page) ?? null, p_lead: link.lead }, config, 10_000);
        result.pictures++;
      } catch {
        // A picture that cannot be copied is simply left out; the lesson does not need it.
      }
    }
  }

  result.partial = late();
  return result;
}
