/**
 * The one list of education sources: what each is, what it needs, how it may be used, and the operations it offers.
 * `/api/edu` looks operations up here; the API Management screen is drawn from here. Adding a source = one entry.
 */

import type { ProviderCategory, ProviderReport, ProviderStatus, SourceCredit } from '@/edu/types';
import { dbConfigFromEnv, rpc } from '@/server/supabase';

import { type Op, type ProviderStats, statsOf } from './core';
import { commons, wikidata, wikipedia, wiktionary } from './knowledge';
import { datamuse, dictionary } from './language';
import { gutendex, openLibrary } from './library';
import { openTrivia } from './quiz';
import { arxiv, crossref, openAlex } from './research';
import { gbif, usgs } from './science';
import { frankfurter, nagerDate, nominatim, restCountries, worldBank } from './world';

type Ops = Record<string, Op<any>>;

export interface Provider {
  id: string;
  name: string;
  area: string;
  category: ProviderCategory;
  docs: string;
  /** Shown under every answer from this source. */
  credit: SourceCredit;
  /** Usage terms and limits worth knowing, in plain words. */
  note: string;
  env: { name: string; required: boolean }[];
  ops: Ops;
  /** A harmless request that proves the source answers: "op" and its query. */
  test?: { op: string; query: Record<string, string> };
}

const free = (p: Omit<Provider, 'category' | 'env'> & { env?: Provider['env'] }): Provider => ({ category: 'FREE_NO_KEY', env: [], ...p });
const contact = { name: 'EDU_CONTACT_EMAIL', required: false };

export const PROVIDERS: Provider[] = [
  free({ id: 'wikipedia', name: 'Wikipedia', area: 'Knowledge Hub', docs: 'https://www.mediawiki.org/wiki/API:REST_API', credit: { name: 'Wikipedia', url: 'https://www.wikipedia.org', licence: 'CC BY-SA 4.0' }, note: 'Text is CC BY-SA 4.0: credit Wikipedia and link to the article. Wikimedia asks for a User-Agent naming the app and a contact.', env: [contact], ops: wikipedia, test: { op: 'summary', query: { title: 'Cameroon' } } }),
  free({ id: 'wikidata', name: 'Wikidata', area: 'Knowledge Hub, World Explorer', docs: 'https://www.wikidata.org/wiki/Wikidata:Data_access', credit: { name: 'Wikidata', url: 'https://www.wikidata.org', licence: 'CC0 (public domain)' }, note: 'Data is CC0. Same User-Agent rule as Wikipedia.', env: [contact], ops: wikidata, test: { op: 'search', query: { q: 'Cameroon' } } }),
  free({ id: 'commons', name: 'Wikimedia Commons', area: 'Knowledge Hub', docs: 'https://commons.wikimedia.org/wiki/Commons:API', credit: { name: 'Wikimedia Commons', url: 'https://commons.wikimedia.org', licence: 'Each picture has its own free licence' }, note: 'Every picture has its own licence and author: both are shown with the picture, with a link to its page.', env: [contact], ops: commons, test: { op: 'images', query: { q: 'Mount Cameroon' } } }),
  free({ id: 'wiktionary', name: 'Wiktionary', area: 'Dictionary (French words)', docs: 'https://en.wiktionary.org/api/rest_v1/', credit: { name: 'Wiktionary', url: 'https://www.wiktionary.org', licence: 'CC BY-SA 4.0' }, note: 'A Wikimedia project, used for French words because the Free Dictionary API only answers for English.', env: [contact], ops: wiktionary, test: { op: 'define', query: { word: 'bonjour', lang: 'fr' } } }),
  free({ id: 'openLibrary', name: 'Open Library', area: 'Digital Library', docs: 'https://openlibrary.org/developers/api', credit: { name: 'Open Library (Internet Archive)', url: 'https://openlibrary.org', licence: 'Catalogue data: CC0' }, note: 'Catalogue data is free. Only books Open Library itself marks "public" are offered for reading; borrowable books open on Open Library. Asks heavy users to identify themselves by User-Agent.', env: [contact], ops: openLibrary, test: { op: 'search', query: { q: 'Things Fall Apart' } } }),
  free({ id: 'gutendex', name: 'Gutendex (Project Gutenberg)', area: 'Digital Library', docs: 'https://gutendex.com', credit: { name: 'Project Gutenberg, through Gutendex', url: 'https://www.gutenberg.org', licence: 'Public domain in the USA' }, note: 'Public-domain books (in the USA). Gutendex is a volunteer-run service with no uptime promise. Books it marks as copyrighted are listed without a Read button.', ops: gutendex, test: { op: 'search', query: { q: 'Dickens' } } }),
  free({ id: 'openAlex', name: 'OpenAlex', area: 'Research Centre', docs: 'https://docs.openalex.org', credit: { name: 'OpenAlex', url: 'https://openalex.org', licence: 'CC0 (public domain)' }, note: 'Data is CC0. No key needed; a contact address (or its optional free key) gives faster, steadier service. "Open access" is shown only when OpenAlex itself says so.', env: [contact, { name: 'OPENALEX_API_KEY', required: false }], ops: openAlex, test: { op: 'search', query: { q: 'malaria Cameroon' } } }),
  free({ id: 'crossref', name: 'Crossref', area: 'Research Centre', docs: 'https://api.crossref.org/swagger-ui/index.html', credit: { name: 'Crossref', url: 'https://www.crossref.org', licence: 'Metadata: free to reuse (facts); abstracts belong to their publishers' }, note: 'Used for DOI look-up and paper details. Does not say whether a paper is free to read, so the app does not claim it. A contact address puts requests in its "polite" pool.', env: [contact], ops: crossref, test: { op: 'doi', query: { doi: '10.1038/nature12373' } } }),
  free({ id: 'arxiv', name: 'arXiv', area: 'Research Centre', docs: 'https://info.arxiv.org/help/api/index.html', credit: { name: 'arXiv', url: 'https://arxiv.org', licence: 'Metadata: CC0. Each paper keeps its own licence' }, note: 'Thank you to arXiv for use of its open access interoperability. Papers are free to read on arXiv; the app links there and does not copy them. Asks for no more than one request every three seconds.', ops: arxiv, test: { op: 'search', query: { q: 'graph theory' } } }),
  free({ id: 'dictionary', name: 'Free Dictionary API', area: 'Dictionary', docs: 'https://dictionaryapi.dev', credit: { name: 'Free Dictionary API (text from Wiktionary)', url: 'https://dictionaryapi.dev', licence: 'CC BY-SA 3.0' }, note: 'English only. A free, donation-funded service with no uptime promise.', ops: dictionary, test: { op: 'define', query: { word: 'school' } } }),
  free({ id: 'datamuse', name: 'Datamuse', area: 'Dictionary', docs: 'https://www.datamuse.com/api/', credit: { name: 'Datamuse', url: 'https://www.datamuse.com/api/', licence: 'Free up to 100,000 requests a day' }, note: 'Free without a key up to 100,000 requests a day; English words only.', ops: datamuse, test: { op: 'words', query: { word: 'happy' } } }),
  free({ id: 'openTrivia', name: 'Open Trivia Database', area: 'Quiz Centre', docs: 'https://opentdb.com/api_config.php', credit: { name: 'Open Trivia Database', url: 'https://opentdb.com', licence: 'CC BY-SA 4.0' }, note: 'Community-written general-knowledge questions, CC BY-SA 4.0. One request every five seconds per server, so questions are fetched in batches and reused. Never shown as examination questions.', ops: openTrivia, test: { op: 'quiz', query: { topic: 'general', count: '5' } } }),
  free({ id: 'worldBank', name: 'World Bank Open Data', area: 'World Explorer', docs: 'https://datahelpdesk.worldbank.org/knowledgebase/articles/889392', credit: { name: 'World Bank Open Data', url: 'https://data.worldbank.org', licence: 'CC BY 4.0' }, note: 'CC BY 4.0. Also supplies the country list, capitals and regions (in place of REST Countries).', ops: worldBank, test: { op: 'series', query: { code: 'CM' } } }),
  { id: 'restCountries', name: 'REST Countries', area: 'World Explorer', category: 'FREE_WITH_KEY', docs: 'https://restcountries.com', credit: { name: 'REST Countries', url: 'https://restcountries.com', licence: 'See its terms' }, note: 'Its key-free versions (v1 to v4) have been switched off. The current version needs a free account key and has a small monthly allowance. Not used by any screen: country facts come from the World Bank and Wikidata instead.', env: [{ name: 'REST_COUNTRIES_API_KEY', required: true }], ops: restCountries },
  free({ id: 'frankfurter', name: 'Frankfurter', area: 'World Explorer', docs: 'https://frankfurter.dev', credit: { name: 'Frankfurter (European Central Bank rates)', url: 'https://frankfurter.dev', licence: 'Free, open source' }, note: 'European Central Bank reference rates, updated on working days. It has no CFA franc: XAF and XOF are worked out from their fixed rate to the euro (655.957) and labelled as such. For study, not for trading.', ops: frankfurter, test: { op: 'rates', query: {} } }),
  free({ id: 'nagerDate', name: 'Nager.Date', area: 'World Explorer', docs: 'https://date.nager.at/Api', credit: { name: 'Nager.Date', url: 'https://date.nager.at', licence: 'Free, open source (MIT)' }, note: 'Public holidays for about 120 countries, Cameroon included. Dates of some religious holidays are estimates.', ops: nagerDate, test: { op: 'holidays', query: { code: 'CM' } } }),
  free({ id: 'nominatim', name: 'Nominatim (OpenStreetMap)', area: 'World Explorer', docs: 'https://operations.osmfoundation.org/policies/nominatim/', credit: { name: '© OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' }, note: 'Usage policy: at most one request a second, results cached, no search-as-you-type, credit OpenStreetMap. The app searches only when Search is pressed. Heavy use needs your own Nominatim server.', env: [contact], ops: nominatim, test: { op: 'search', query: { q: 'Buea' } } }),
  free({ id: 'usgs', name: 'USGS Earthquake Catalog', area: 'Science Explorer', docs: 'https://earthquake.usgs.gov/fdsnws/event/1/', credit: { name: 'U.S. Geological Survey', url: 'https://earthquake.usgs.gov', licence: 'Public domain' }, note: 'United States government data, public domain. Credit USGS.', ops: usgs, test: { op: 'quakes', query: { span: 'day', min: '5' } } }),
  free({ id: 'gbif', name: 'GBIF', area: 'Science Explorer', docs: 'https://techdocs.gbif.org/en/openapi/', credit: { name: 'GBIF, the Global Biodiversity Information Facility', url: 'https://www.gbif.org', licence: 'Names and classification: CC BY 4.0' }, note: 'Species names and classification are CC BY 4.0. Records come from many datasets, each with its own licence (CC0, CC BY or CC BY-NC): the app shows counts only and links to GBIF.', ops: gbif, test: { op: 'search', query: { q: 'lion' } } }),
  { id: 'mathjs', name: 'Math.js', area: 'Mathematics Lab', category: 'LIBRARY', docs: 'https://mathjs.org/docs/', credit: { name: 'Math.js', url: 'https://mathjs.org', licence: 'Apache 2.0' }, note: 'A library inside the app (no internet needed). Its own parser works out each expression: JavaScript eval is never used, and its import, evaluate-from-text and function-creating features are switched off.', env: [], ops: {} },
  { id: 'nerdamer', name: 'Nerdamer', area: 'Mathematics Lab', category: 'LIBRARY', docs: 'https://nerdamer.com/documentation.html', credit: { name: 'Nerdamer', url: 'https://nerdamer.com', licence: 'MIT' }, note: 'A library inside the app (no internet needed) for algebra: solving equations, expanding, factorising, simplifying.', env: [], ops: {} },
];

export const providerOf = (id: string): Provider | undefined => PROVIDERS.find((p) => p.id === id);

/* ------------------------------------------------------------------ on/off switches and saved counts */

interface AdminState {
  settings: Record<string, boolean>;
  stats: Record<string, Partial<ProviderStats>>;
  cached: number | null;
}

/** Switches flipped on this server when there is no database to keep them in. Lost on restart, and the screen says so. */
const localSwitch = new Map<string, boolean>();
let state: { value: AdminState; at: number } | null = null;

export function resetRegistryState(): void {
  localSwitch.clear();
  state = null;
}

async function adminState(maxAgeMs = 30000): Promise<AdminState> {
  if (!dbConfigFromEnv()) return { settings: Object.fromEntries(localSwitch), stats: {}, cached: null };
  if (state && Date.now() - state.at < maxAgeMs) return state.value;
  try {
    const raw = await rpc<Partial<AdminState> | null>('edu_admin_state', {}, undefined, 3000);
    const value: AdminState = { settings: raw?.settings ?? {}, stats: raw?.stats ?? {}, cached: typeof raw?.cached === 'number' ? raw.cached : null };
    state = { value, at: Date.now() };
    return value;
  } catch {
    // Migration 0025 not run yet, or the database is slow: every source stays on, counts come from this server's memory.
    return state?.value ?? { settings: Object.fromEntries(localSwitch), stats: {}, cached: null };
  }
}

export async function isEnabled(id: string): Promise<boolean> {
  return (await adminState()).settings[id] !== false;
}

/** Whether switches and counts are being kept in the database (true) or only in this server's memory (false). */
export const persists = () => !!dbConfigFromEnv();

export async function setEnabled(id: string, enabled: boolean, by: string): Promise<void> {
  localSwitch.set(id, enabled);
  state = null;
  if (dbConfigFromEnv()) await rpc('edu_provider_set', { p_provider: id, p_enabled: enabled, p_by: by }, undefined, 4000);
}

export const missingEnv = (p: Provider, env: Record<string, string | undefined> = process.env) => p.env.filter((e) => e.required && !env[e.name]?.trim()).map((e) => e.name);

export function statusOf(p: Provider, enabled: boolean, s: ProviderStats, env: Record<string, string | undefined> = process.env, now = Date.now()): ProviderStatus {
  if (p.category === 'LIBRARY') return 'BUILT IN';
  if (!enabled) return 'DISABLED';
  if (missingEnv(p, env).length) return 'NOT CONFIGURED';
  const lastOk = s.lastOkAt ?? 0;
  // "Rate limited" for ten minutes after the source last said so, unless it has answered properly since.
  if (s.lastRateLimitedAt && s.lastRateLimitedAt > lastOk && now - s.lastRateLimitedAt < 600000) return 'RATE LIMITED';
  if (s.lastErrorAt && s.lastErrorAt > lastOk) return 'ERROR';
  return lastOk ? 'CONNECTED' : 'READY';
}

/** One row per source for the API Management screen. Carries the NAMES of environment variables and whether each is set; never a value. */
export async function reports(env: Record<string, string | undefined> = process.env): Promise<{ providers: ProviderReport[]; persisted: boolean; cached: number | null }> {
  const saved = await adminState(0);
  const providers = PROVIDERS.map((p): ProviderReport => {
    const memory = statsOf(p.id);
    const db = saved.stats[p.id];
    const stats: ProviderStats = db ? { ...memory, ...db, cacheHits: memory.cacheHits } : memory;
    const enabled = saved.settings[p.id] !== false;
    return {
      id: p.id,
      name: p.name,
      area: p.area,
      category: p.category,
      status: statusOf(p, enabled, stats, env),
      enabled,
      env: p.env.map((e) => ({ name: e.name, required: e.required, set: !!env[e.name]?.trim() })),
      docs: p.docs,
      licence: p.credit.licence,
      note: p.note,
      canTest: !!p.test,
      stats: { requests: stats.requests ?? 0, ok: stats.ok ?? 0, errors: stats.errors ?? 0, rateLimited: stats.rateLimited ?? 0, cacheHits: memory.cacheHits, lastOkAt: stats.lastOkAt ?? null, lastErrorAt: stats.lastErrorAt ?? null, lastRateLimitedAt: stats.lastRateLimitedAt ?? null, lastError: stats.lastError ?? null },
    };
  });
  return { providers, persisted: persists(), cached: saved.cached };
}
