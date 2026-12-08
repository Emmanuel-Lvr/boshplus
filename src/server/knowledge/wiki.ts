/**
 * Polite clients for the open knowledge sources the lesson engine reads when the store has nothing on a topic yet:
 *
 *   - Wikipedia in English and French (CC BY-SA 4.0): the main text;
 *   - Simple English Wikipedia (CC BY-SA 4.0): the same topics in plain English, a good fit for O Level;
 *   - English Wikibooks (CC BY-SA 4.0): open textbooks, written to teach rather than to describe;
 *   - Wikidata (CC0): short structured facts (formula, atomic number, inventor...);
 *   - Wikimedia Commons (licence per file, checked file by file): pictures and labelled diagrams.
 *
 * Wikimedia's API etiquette is followed: one request at a time per site with a pause, `maxlag`, Retry-After obeyed,
 * a User-Agent that names BoshPlus (and KB_CONTACT, an email, when it is set), and answers kept for an hour so the same
 * question is never asked twice. Everything that comes back is plain text (stripMarkup) before it is stored.
 */

import { classifyLicence, commonsAttribution, WIKIPEDIA_TEXT, wikipediaAttribution, type LicenceInfo } from './licences';
import { chunkSections, firstSentences, fold, sha256, splitSections, stripMarkup } from './text';

export type WikiSite = 'en.wikipedia.org' | 'fr.wikipedia.org' | 'simple.wikipedia.org' | 'en.wikibooks.org' | 'www.wikidata.org' | 'commons.wikimedia.org';

export class WikiError extends Error {}

export const userAgent = (): string => {
  const contact = (process.env.KB_CONTACT ?? process.env.EDU_CONTACT_EMAIL ?? '').trim();
  return `BoshPlusKnowledgeBot/1.1 (https://boshplus.vercel.app${contact ? `; ${contact}` : ''})`;
};

/* ------------------------------------------------------------------ polite fetching */

const PAUSE_MS = 200;
const TTL_MS = 60 * 60 * 1000;
const MAX_CACHED = 400;
const cache = new Map<string, { at: number; body: unknown }>();
/** The last request to each site, so requests to one site go one after the other with a pause between them. */
const queues = new Map<string, Promise<unknown>>();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** For tests. */
export function resetWikiCache(): void {
  cache.clear();
  queues.clear();
}

export const apiUrl = (site: WikiSite, params: Record<string, string>): string =>
  `https://${site}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;

/** GET JSON from a Wikimedia API, queued per site, retried on 429/5xx/maxlag, cached for an hour. */
export async function wikiJson<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.body as T;
  const host = new URL(url).host;
  const previous = queues.get(host) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      await wait(PAUSE_MS);
      let res: Response;
      try {
        res = await fetch(url, { headers: { 'user-agent': userAgent(), 'api-user-agent': userAgent(), accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
      } catch {
        await wait(1000 * (attempt + 1));
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        await wait(Math.min(Number(res.headers.get('retry-after')) || 2 * (attempt + 1), 20) * 1000);
        continue;
      }
      if (!res.ok) throw new WikiError(`${res.status} from ${host}`);
      const body = (await res.json()) as { error?: { code?: string; info?: string } };
      if (body?.error?.code === 'maxlag' || /too-busy|ratelimited/.test(body?.error?.code ?? '')) {
        await wait(Math.min(Number(res.headers.get('retry-after')) || 5, 20) * 1000);
        continue;
      }
      if (body?.error) throw new WikiError(`${host}: ${body.error.code}`);
      if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
      cache.set(url, { at: Date.now(), body });
      return body as T;
    }
    throw new WikiError(`${host} did not answer`);
  });
  queues.set(host, run);
  return run;
}

/** GET a picture's bytes (a Commons thumbnail), queued like the API calls. Refuses anything over `max` bytes. */
export async function wikiBytes(url: string, max = 2 * 1024 * 1024): Promise<Uint8Array> {
  const host = new URL(url).host;
  if (!/(^|\.)wikimedia\.org$/.test(host)) throw new WikiError('pictures are only fetched from Wikimedia');
  const previous = queues.get(host) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(async () => {
    await wait(PAUSE_MS);
    const res = await fetch(url, { headers: { 'user-agent': userAgent(), accept: 'image/*' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new WikiError(`${res.status} for a picture`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > max) throw new WikiError('picture too large');
    return bytes;
  });
  queues.set(host, run);
  return run;
}

/* ------------------------------------------------------------------ choosing the right article */

/** Articles and pictures that are not for a school study app, whatever the search matched. */
export const UNSUITABLE = /(vagin|penile|penis|erotic|pornograph|sexual intercourse|masturbat|nude|naked(?! eye)|sex work|prostitut|gore|corpse|autopsy|torture|suicide|execution)/i;
const DIAGRAM_FILE = /(diagram|schema|scheme|structure|cycle|anatomy|label|_en\.(svg|png)|en\.svg)/i;
const BAD_FILE = /(icon|logo|flag|symbol|stub|commons-logo|wiki|question_book|edit-clear|padlock|crystal|nuvola|portal|ambox|text-x|folder|disambig|red_pencil|increase|decrease|steady|map_marker|loudspeaker|audio|\.ogg|\.oga|\.webm|\.ogv|\.pdf|\.djvu|\.tif)/i;
/** Short descriptions of pages that are not a school topic. */
const NOT_A_TOPIC =
  /\b(film|album|single|song|band|musician|singer|rapper|actor|actress|footballer|golfer|player|coach|politician|writer|poet|painter|businessman|television|tv series|novel by|video game|episode|company|brand|magazine|newspaper|journal|racehorse|fictional|character in|organi[sz]ation|society|agency|military|police|armed|region|national park|city|town|village)\b|\b\d{4} (book|documentary)\b|\(born \d{4}\)|\b\d{4}[–-]\d{4}\b/i;
const NOT_AN_ARTICLE = /\(disambiguation\)|^list of|^outline of|^index of|^timeline of|\((film|album|song|band|novel|tv series|video game)\)/i;

/** The field a subject belongs to, added to searches so a word with several meanings lands in the right one. */
const DISCIPLINE: [RegExp, string][] = [
  [/bio|food|agri/, 'biology'],
  [/physics/, 'physics'],
  [/chem/, 'chemistry'],
  [/math|stat/, 'mathematics'],
  [/-cs|ict|comput|network|db|software/, 'computing'],
  [/geology/, 'geology'],
  [/geo/, 'geography'],
  [/econ/, 'economics'],
  [/commerce|account|business|market|manag/, 'business'],
];
export const disciplineOf = (subjectId: string): string => DISCIPLINE.find(([re]) => re.test(subjectId))?.[1] ?? '';

/** Words that show an article belongs to a subject's field, beyond the subject's own name. */
const FIELD_WORDS: Record<string, string> = {
  biology: 'biology biological biochemistry cell organism protein enzyme tissue organ gene plant animal',
  physics: 'physics physical force energy motion mass wave electric magnetic gravity',
  chemistry: 'chemistry chemical compound element reaction molecule atom acid',
  mathematics: 'mathematics mathematical number equation geometry function algebra statistics',
  computing: 'computer computing algorithm software program programming data network',
  geology: 'geology rock mineral earth',
  geography: 'geography climate population land earth',
  economics: 'economics economic market price money trade',
  business: 'business accounting finance market management trade',
};
export const fieldWordsOf = (subjectId: string): string => FIELD_WORDS[disciplineOf(subjectId)] ?? disciplineOf(subjectId);

/** Plural to singular, enough to match titles ("forces" = "Force", "viruses" = "Virus", "bodies" = "Body"). */
const stemOf = (word: string) => {
  // British and American spellings match ("normalisation" = "normalization", "analyse" = "analyze", "colour" = "color").
  const w = word.replace(/isation/, 'ization').replace(/ise(s|d)?$/, 'ize$1').replace(/yse(s|d)?$/, 'yze$1').replace(/our$/, 'or');
  if (w.length <= 3) return w;
  if (/ies$/.test(w)) return `${w.slice(0, -3)}y`;
  if (/(ss|us|is)$/.test(w)) return w;
  if (/(s|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
};
export const keyWords = (t: string): string[] =>
  fold(t)
    .split(' ')
    .filter((w) => w.length > 2 && !/^(the|and|for|with|of|in|on|to|its|their|des|les|une|pour|dans|sur)$/.test(w))
    .map(stemOf);

/** Two words of the same family: equal, or sharing their first 5 letters ("enzyme" and "enzymology", "biology" and "biological"). */
export const related = (a: string, b: string): boolean => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

interface SearchHit {
  title: string;
}

export async function searchTitles(site: WikiSite, query: string, limit = 6): Promise<string[]> {
  const res = await wikiJson<{ query?: { search?: SearchHit[] } }>(apiUrl(site, { action: 'query', list: 'search', srsearch: query, srlimit: String(limit), srnamespace: '0', srprop: '' }));
  return (res.query?.search ?? []).map((r) => r.title);
}

/**
 * The article a phrase is really about on one wiki: of the top results, the one whose title holds most of the phrase's
 * words, whose short description is not a film, person or company, and that is not a disambiguation page. Null when no
 * result is close enough: a wrong article is worse than none.
 */
export async function pickArticle(site: WikiSite, phrase: string, ctx: { subjectId: string; topic?: string; needsField?: boolean }): Promise<string | null> {
  const want = new Set(keyWords(phrase));
  if (want.size === 0) return null;
  const discipline = disciplineOf(ctx.subjectId);
  const field = keyWords(`${fieldWordsOf(ctx.subjectId)} ${ctx.topic ?? ''}`);
  const topicWords = keyWords(ctx.topic ?? '');
  const subjectWords = keyWords(fieldWordsOf(ctx.subjectId));
  /**
   * A sub-point of a topic ("cofactors" under Enzymology) must be about that topic: its title or short description shares
   * a word with the topic ("...required for an enzyme's activity"), or its title names the subject in brackets
   * ("Moment (physics)"). So "Mechanism of action" (of drugs) is not taken for Enzymology's "mechanism of action".
   */
  const inField = (title: string, description = '') => {
    if (!ctx.needsField) return true;
    if (keyWords(`${title} ${description}`).some((w) => topicWords.some((t) => related(w, t)))) return true;
    const bracket = title.match(/\(([^)]+)\)\s*$/)?.[1] ?? '';
    return !!bracket && keyWords(bracket).some((w) => subjectWords.some((f) => related(w, f)));
  };

  // 1. The phrase as a title, following Wikipedia's redirects ("Enzymology" is the article "Enzyme").
  if (site !== 'en.wikibooks.org') {
    type Direct = { title: string; missing?: boolean; description?: string; pageprops?: { disambiguation?: string } };
    const direct = await wikiJson<{ query?: { pages?: Direct[] } }>(apiUrl(site, { action: 'query', titles: phrase.charAt(0).toUpperCase() + phrase.slice(1), prop: 'description|pageprops', ppprop: 'disambiguation', redirects: '1' }));
    const d = direct.query?.pages?.[0];
    const description = d?.description ?? '';
    if (d && !d.missing && d.pageprops?.disambiguation === undefined && !NOT_A_TOPIC.test(description) && !UNSUITABLE.test(description) && !UNSUITABLE.test(d.title) && inField(d.title, description)) return d.title;
  }

  // 2. A search, keeping the result whose title holds most of the phrase's words.
  // A sub-point is searched with its topic ("inhibitors Enzymology" finds "Enzyme inhibitor"), the topic with its subject.
  const context = ctx.needsField && ctx.topic ? ctx.topic : discipline;
  const results = [...(await searchTitles(site, `${phrase} ${context}`.trim())), ...(await searchTitles(site, `${phrase} ${discipline}`.trim()))].filter((t) => !UNSUITABLE.test(t) && !NOT_AN_ARTICLE.test(t));
  const seen = new Set<string>();
  const candidates: { title: string; score: number }[] = [];
  results.forEach((title, rank) => {
    if (seen.has(title)) return;
    seen.add(title);
    // A Wikibooks chapter is matched on its own name, not its book's ("Book/Chapter" -> "Chapter").
    const name = title.split('/').pop()!.replace(/ \(.*\)$/, '');
    const words = new Set(keyWords(name));
    const shared = [...want].filter((w) => words.has(w)).length;
    if (shared / want.size < 0.6) return;
    const exact = words.size === want.size && shared === want.size;
    const extra = [...words].filter((w) => !want.has(w));
    // An extra title word that names the topic is no dilution: "Enzyme inhibitor" for "inhibitors" under Enzymology.
    const onTopic = extra.filter((w) => topicWords.some((t) => related(w, t))).length;
    candidates.push({ title, score: (exact ? 5 : 0) + (shared / want.size) * 3 - (extra.length - onTopic) * 0.5 + onTopic * 1.5 - rank * 0.05 });
  });
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return null;
  if (site === 'en.wikibooks.org') return candidates[0].score > 2 && inField(candidates[0].title) ? candidates[0].title : null;

  // Short descriptions weed out films, people, companies and other pages that are not about the topic.
  type Described = { title: string; missing?: boolean; description?: string; pageprops?: { disambiguation?: string } };
  const res = await wikiJson<{ query?: { pages?: Described[]; redirects?: { from: string; to: string }[] } }>(
    apiUrl(site, { action: 'query', titles: candidates.slice(0, 4).map((c) => c.title).join('|'), prop: 'description|pageprops', ppprop: 'disambiguation', redirects: '1' }),
  );
  const pages = new Map((res.query?.pages ?? []).map((p) => [p.title, p]));
  const redirected = new Map((res.query?.redirects ?? []).map((r) => [r.from, r.to]));
  let best: { title: string; score: number } | null = null;
  for (const c of candidates.slice(0, 4)) {
    const p = pages.get(redirected.get(c.title) ?? c.title);
    if (!p || p.missing || p.pageprops?.disambiguation !== undefined) continue;
    const description = p.description ?? '';
    if (NOT_A_TOPIC.test(description) || UNSUITABLE.test(description) || !inField(p.title, description)) continue;
    const offField = /\b(history|chinese|dynasty|period|war|battle|empire|religion)\b/i.test(description) && !/history|geo/.test(ctx.subjectId);
    const score = c.score + (keyWords(description).some((w) => field.some((f) => related(w, f))) ? 1.5 : 0) - (offField ? 3 : 0);
    if (!best || score > best.score) best = { title: p.title, score };
  }
  return best && best.score > 1 ? best.title : null;
}

/* ------------------------------------------------------------------ reading a page */

export interface WikiPage {
  site: WikiSite;
  pageid: number;
  title: string;
  extract: string;
  revision: string | null;
  qid: string | null;
  /** The French article on the same subject (from Wikipedia's language links), when there is one. */
  frTitle: string | null;
  /** Commons file titles worth showing: the lead picture first, then up to two diagrams. */
  pictures: { title: string; lead: boolean }[];
}

interface RawPage {
  pageid?: number;
  title: string;
  missing?: boolean;
  extract?: string;
  lastrevid?: number;
  pageprops?: { wikibase_item?: string; disambiguation?: string };
  pageimage?: string;
  images?: { title: string }[];
  langlinks?: { lang: string; title: string }[];
}

/** One page as plain text, with its Wikidata id, French twin and picture files. Null when missing, unsuitable or too short. */
export async function readPage(site: WikiSite, title: string, minLength = 400): Promise<WikiPage | null> {
  const isWikipedia = site.endsWith('wikipedia.org');
  const params: Record<string, string> = { action: 'query', titles: title, prop: 'extracts|info|pageprops', explaintext: '1', exsectionformat: 'wiki', ppprop: 'wikibase_item|disambiguation', redirects: '1' };
  if (isWikipedia) {
    params.prop += '|pageimages|images';
    params.piprop = 'name';
    params.imlimit = 'max';
  }
  if (site === 'en.wikipedia.org') {
    params.prop += '|langlinks';
    params.lllang = 'fr';
  }
  const res = await wikiJson<{ query?: { pages?: RawPage[] } }>(apiUrl(site, params));
  const page = res.query?.pages?.[0];
  if (!page || page.missing || !page.pageid || page.pageprops?.disambiguation !== undefined) return null;
  const extract = page.extract ?? '';
  if (extract.length < minLength || UNSUITABLE.test(page.title)) return null;

  const pictures: WikiPage['pictures'] = [];
  if (page.pageimage && !BAD_FILE.test(page.pageimage)) pictures.push({ title: `File:${page.pageimage.replace(/_/g, ' ')}`, lead: true });
  for (const img of page.images ?? []) {
    if (pictures.length >= 3) break;
    const t = img.title.replace(/_/g, ' ');
    if (BAD_FILE.test(t) || !DIAGRAM_FILE.test(t) || pictures.some((p) => p.title === t)) continue;
    pictures.push({ title: t, lead: false });
  }
  const qid = page.pageprops?.wikibase_item;
  return {
    site,
    pageid: page.pageid,
    title: page.title,
    extract,
    revision: page.lastrevid ? String(page.lastrevid) : null,
    qid: qid && /^Q\d{1,12}$/.test(qid) ? qid : null,
    frTitle: page.langlinks?.find((l) => l.lang === 'fr')?.title ?? null,
    pictures,
  };
}

/* ------------------------------------------------------------------ into the store's shape */

const MAX_TEXT = 9000;

const SITE_NAME: Partial<Record<WikiSite, string>> = { 'simple.wikipedia.org': 'Simple English Wikipedia', 'en.wikibooks.org': 'Wikibooks' };

/** The credit line for a page, by site (TASL: title, author, source, licence). */
export function pageAttribution(page: Pick<WikiPage, 'site' | 'title'>): string {
  if (page.site === 'en.wikipedia.org') return wikipediaAttribution(page.title, 'en');
  if (page.site === 'fr.wikipedia.org') return wikipediaAttribution(page.title, 'fr');
  const name = SITE_NAME[page.site] ?? page.site;
  return `"${page.title}", ${name} (${name} contributors), licensed under ${WIKIPEDIA_TEXT.name}`;
}

export interface StoreDocument {
  doc: {
    source: 'wikipedia' | 'wikibooks' | 'openstax' | 'owner';
    lang: 'en' | 'fr';
    external_id: string;
    title: string;
    url: string;
    revision: string | null;
    licence: string;
    licence_url: string;
    attribution: string;
    qid: string | null;
    subjects: string[];
    topics: string[];
    summary: string;
    content_hash: string;
    fetched_at: string;
  };
  chunks: { heading: string; body: string }[];
}

/**
 * A page as the knowledge store keeps it (kb_upsert_document): passages cut from the plain text, at most 9,000
 * characters per page (the free database plan holds 500 MB), with the credit line and a content hash for versioning.
 * Simple English pages are kept apart from English Wikipedia ones by their id ("simple:<pageid>").
 */
export function toStoreDocument(page: WikiPage, subjectId: string, topic: string): StoreDocument | null {
  const sections = splitSections(page.title, page.extract.slice(0, MAX_TEXT * 2));
  let budget = MAX_TEXT;
  const kept = [];
  for (const s of sections) {
    if (budget <= 0) break;
    kept.push({ heading: s.heading, body: s.body.slice(0, budget) });
    budget -= s.body.length;
  }
  const chunks = chunkSections(kept, 1200, 120).slice(0, 40);
  if (chunks.length === 0) return null;
  const text = chunks.map((c) => `${c.heading}\n${c.body}`).join('\n\n');
  const lang = page.site === 'fr.wikipedia.org' ? 'fr' : 'en';
  return {
    doc: {
      source: page.site === 'en.wikibooks.org' ? 'wikibooks' : 'wikipedia',
      lang,
      external_id: page.site === 'simple.wikipedia.org' ? `simple:${page.pageid}` : String(page.pageid),
      title: page.title.slice(0, 300),
      url: `https://${page.site}/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`.slice(0, 600),
      revision: page.revision,
      licence: WIKIPEDIA_TEXT.name,
      licence_url: WIKIPEDIA_TEXT.url!,
      attribution: pageAttribution(page),
      qid: page.qid,
      subjects: [subjectId],
      topics: topic ? [topic.slice(0, 200)] : [],
      summary: firstSentences(chunks[0].body, 2, 600),
      content_hash: sha256(text),
      fetched_at: new Date().toISOString(),
    },
    chunks,
  };
}

/* ------------------------------------------------------------------ Wikidata */

/** Wikidata properties worth keeping as facts, with their English and French names. */
const PROPERTIES: Record<string, [string, string]> = {
  P31: ['instance of', 'nature de l’élément'],
  P279: ['subclass of', 'sous-classe de'],
  P361: ['part of', 'partie de'],
  P527: ['has part', 'comprend'],
  P274: ['chemical formula', 'formule chimique'],
  P246: ['element symbol', 'symbole chimique'],
  P1086: ['atomic number', 'numéro atomique'],
  P2067: ['mass', 'masse'],
  P2101: ['melting point', 'point de fusion'],
  P2102: ['boiling point', 'point d’ébullition'],
  P61: ['discoverer or inventor', 'découvreur ou inventeur'],
  P575: ['time of discovery or invention', 'date de découverte ou d’invention'],
  P2283: ['uses', 'utilise'],
  P366: ['has use', 'usage'],
  P1542: ['has effect', 'a pour effet'],
  P828: ['has cause', 'a pour cause'],
};

export interface StoreFact {
  qid: string;
  label_en: string;
  label_fr: string;
  description_en: string;
  description_fr: string;
  claims: { p: string; label: string; label_fr: string; value: string; value_fr: string }[];
  revision: string | null;
}

interface WdValue {
  value?: string | { id?: string; amount?: string; unit?: string; time?: string };
}
interface WdEntity {
  id: string;
  missing?: string;
  lastrevid?: number;
  labels?: Record<string, { value: string }>;
  descriptions?: Record<string, { value: string }>;
  claims?: Record<string, { mainsnak?: { datavalue?: WdValue } }[]>;
}

/** Labels, descriptions and the useful claims of up to 50 Wikidata items, values named in English and French. */
export async function wikidataFacts(qids: string[]): Promise<StoreFact[]> {
  const ids = [...new Set(qids.filter((q) => /^Q\d{1,12}$/.test(q)))].slice(0, 50);
  if (ids.length === 0) return [];
  const res = await wikiJson<{ entities?: Record<string, WdEntity> }>(apiUrl('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims|info', languages: 'en|fr' }));
  const entities = Object.values(res.entities ?? {}).filter((e) => e.missing === undefined);
  const valueIds = new Set<string>();
  for (const e of entities)
    for (const p of Object.keys(PROPERTIES))
      for (const c of e.claims?.[p] ?? []) {
        const v = c.mainsnak?.datavalue?.value;
        if (v && typeof v === 'object') {
          if (v.id) valueIds.add(v.id);
          const unit = v.unit?.split('/').pop();
          if (unit && /^Q\d+$/.test(unit)) valueIds.add(unit);
        }
      }
  const labels = new Map<string, { en: string; fr: string }>();
  const list = [...valueIds].slice(0, 50);
  if (list.length) {
    const named = await wikiJson<{ entities?: Record<string, WdEntity> }>(apiUrl('www.wikidata.org', { action: 'wbgetentities', ids: list.join('|'), props: 'labels', languages: 'en|fr' }));
    for (const [id, e] of Object.entries(named.entities ?? {})) labels.set(id, { en: e.labels?.en?.value ?? '', fr: e.labels?.fr?.value ?? '' });
  }
  const valueText = (dv?: WdValue): { en: string; fr: string } | null => {
    const v = dv?.value;
    if (v == null) return null;
    if (typeof v === 'string') return { en: v, fr: v };
    if (v.id) return labels.get(v.id) ?? null;
    if (v.amount) {
      const unitId = v.unit && v.unit !== '1' ? v.unit.split('/').pop() : undefined;
      const unit = unitId ? labels.get(unitId) : undefined;
      const n = String(v.amount).replace(/^\+/, '');
      return { en: `${n}${unit?.en ? ` ${unit.en}` : ''}`, fr: `${n}${unit?.fr || unit?.en ? ` ${unit.fr || unit.en}` : ''}` };
    }
    if (v.time) {
      const year = v.time.match(/^[+-]?0*(\d+)/)?.[1];
      return year ? { en: year, fr: year } : null;
    }
    return null;
  };
  return entities.map((e) => {
    const claims: StoreFact['claims'] = [];
    for (const [p, [en, fr]] of Object.entries(PROPERTIES)) {
      for (const c of (e.claims?.[p] ?? []).slice(0, 3)) {
        const v = valueText(c.mainsnak?.datavalue);
        if (v && (v.en || v.fr)) claims.push({ p, label: en, label_fr: fr, value: stripMarkup(v.en || v.fr, 200), value_fr: stripMarkup(v.fr || v.en, 200) });
      }
    }
    return {
      qid: e.id,
      label_en: stripMarkup(e.labels?.en?.value ?? '', 200),
      label_fr: stripMarkup(e.labels?.fr?.value ?? '', 200),
      description_en: stripMarkup(e.descriptions?.en?.value ?? '', 400),
      description_fr: stripMarkup(e.descriptions?.fr?.value ?? '', 400),
      claims,
      revision: e.lastrevid ? String(e.lastrevid) : null,
    };
  });
}

/* ------------------------------------------------------------------ Commons */

export interface CommonsPicture {
  file_title: string;
  sha1: string;
  storage_path: string;
  source_url: string;
  mime: string;
  width: number;
  height: number;
  licence: string;
  licence_url: string;
  artist: string;
  attribution: string;
  description_en: string;
  description_fr: string;
  subjects: string[];
  /** Where to download the 960-px copy from (not stored: the copy goes into our own Storage). */
  thumbUrl: string;
}

interface ImageInfo {
  thumburl?: string;
  thumbwidth?: number;
  thumbheight?: number;
  descriptionurl?: string;
  sha1?: string;
  mime?: string;
  extmetadata?: Record<string, { value?: string }>;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

/**
 * The pictures among `fileTitles` we may use, with their credits. Each file's licence is read from Commons and checked
 * (public domain, CC0, CC BY and CC BY-SA only; never NC, ND, fair use or unknown). Files that are not on Commons (local,
 * non-free uploads) and unsuitable pictures are left out.
 */
export async function commonsPictures(fileTitles: string[], subjectId: string): Promise<CommonsPicture[]> {
  const titles = [...new Set(fileTitles)].slice(0, 20);
  if (titles.length === 0) return [];
  const res = await wikiJson<{ query?: { pages?: { title: string; missing?: boolean; imageinfo?: ImageInfo[] }[] } }>(
    apiUrl('commons.wikimedia.org', { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|size|sha1|mime|extmetadata', iiurlwidth: '960', iiextmetadatalanguage: 'en', redirects: '1' }),
  );
  const out: CommonsPicture[] = [];
  for (const p of res.query?.pages ?? []) {
    const info = p.imageinfo?.[0];
    if (!info || p.missing || !info.thumburl || !info.sha1 || !/^[0-9a-f]{40}$/.test(info.sha1) || !info.descriptionurl?.startsWith('https://')) continue;
    if (!info.thumbwidth || !info.thumbheight) continue;
    const meta = info.extmetadata ?? {};
    const description = stripMarkup(meta.ImageDescription?.value ?? '', 1000);
    if (UNSUITABLE.test(p.title) || UNSUITABLE.test(description)) continue;
    const licence: LicenceInfo | null = classifyLicence(meta.LicenseShortName?.value, meta.LicenseUrl?.value);
    if (!licence || !info.mime || !EXT[info.mime]) continue;
    const thumbMime = /\.png$/i.test(info.thumburl) ? 'image/png' : /\.jpe?g$/i.test(info.thumburl) ? 'image/jpeg' : /\.webp$/i.test(info.thumburl) ? 'image/webp' : /\.gif$/i.test(info.thumburl) ? 'image/gif' : info.mime;
    const ext = EXT[thumbMime];
    if (!ext) continue;
    const artist = stripMarkup(meta.Artist?.value ?? '', 300);
    out.push({
      file_title: p.title,
      sha1: info.sha1,
      storage_path: `commons/${info.sha1.slice(0, 2)}/${info.sha1}.${ext}`,
      source_url: info.descriptionurl,
      mime: thumbMime,
      width: info.thumbwidth ?? 0,
      height: info.thumbheight ?? 0,
      licence: licence.name,
      licence_url: licence.url ?? '',
      artist,
      attribution: commonsAttribution(artist, licence),
      description_en: description,
      description_fr: '',
      subjects: [subjectId],
      thumbUrl: info.thumburl,
    });
  }
  return out;
}
