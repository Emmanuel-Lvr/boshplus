/** The shapes the education routes answer with. Shared by the server (which builds them) and the app (which shows them). */

export interface TopicHit {
  title: string;
  description: string;
  thumb: string | null;
}

export interface Article {
  title: string;
  description: string;
  extract: string;
  image: string | null;
  /** The full article on Wikipedia. */
  url: string;
  lang: 'en' | 'fr';
}

export interface Entity {
  id: string;
  label: string;
  description: string;
  url: string;
}

export interface MediaImage {
  title: string;
  thumb: string;
  /** The file's page on Wikimedia Commons, where its author and licence are shown in full. */
  url: string;
  author: string;
  licence: string;
}

export type BookSource = 'openlibrary' | 'gutenberg';
/** free: the whole book can be read at no cost. borrow: a library loan. info: details only. */
export type BookAccess = 'free' | 'borrow' | 'info';

export interface Book {
  id: string;
  source: BookSource;
  title: string;
  authors: string[];
  year: number | null;
  publisher: string;
  cover: string | null;
  description: string;
  /** The book's page at the source. */
  url: string;
  /** Where the whole book can be read, when `access` is 'free'. */
  readUrl: string | null;
  access: BookAccess;
}

export type PaperSource = 'openalex' | 'crossref' | 'arxiv';

export interface Paper {
  id: string;
  source: PaperSource;
  title: string;
  authors: string[];
  year: number | null;
  venue: string;
  doi: string | null;
  abstract: string;
  citations: number | null;
  /** true only when the source itself says the paper is open access; null when it does not say. */
  openAccess: boolean | null;
  /** The paper's page (publisher, DOI or repository). */
  url: string;
  /** A copy the source lists as free to read, if any. */
  freeUrl: string | null;
}

export interface WordSense {
  definition: string;
  example: string;
}
export interface WordMeaning {
  partOfSpeech: string;
  senses: WordSense[];
  synonyms: string[];
  antonyms: string[];
}
export interface WordEntry {
  word: string;
  phonetic: string;
  /** A recording of the word, when the source has one. */
  audio: string | null;
  meanings: WordMeaning[];
  /** The licence the source gives for this entry. */
  licence: string;
  sourceUrl: string | null;
}

export interface TriviaQuestion {
  id: string;
  question: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  kind: 'multiple' | 'boolean';
}

export interface Quake {
  id: string;
  place: string;
  magnitude: number;
  time: number;
  depthKm: number | null;
  url: string;
}

export interface Species {
  key: number;
  /** Records of it that scientists have shared with GBIF: worldwide and in Cameroon. null when not asked for. */
  records: { world: number | null; cameroon: number | null } | null;
  scientificName: string;
  commonName: string;
  rank: string;
  kingdom: string;
  phylum: string;
  className: string;
  order: string;
  family: string;
  status: string;
  url: string;
}

export interface CountryRow {
  code: string;
  name: string;
  region: string;
  capital: string;
  flag: string;
  african: boolean;
}

export interface CountryStat {
  id: string;
  label: string;
  value: number | null;
  year: string;
}

export interface Country extends CountryRow {
  income: string;
  languages: string[];
  currencies: { name: string; code: string }[];
  latitude: number | null;
  longitude: number | null;
  stats: CountryStat[];
}

export interface Place {
  name: string;
  latitude: number;
  longitude: number;
  kind: string;
  /** OpenStreetMap's page for the place. */
  url: string;
}

export interface Rates {
  base: string;
  date: string;
  rates: Record<string, number>;
  /** Currencies whose rate is a fixed legal peg rather than a market quote (e.g. XAF to EUR). */
  pegged: string[];
}

export interface Holiday {
  date: string;
  name: string;
  localName: string;
}

/** How a source may be used. Every source in the app today is the first kind, or a library that ships inside the app. */
export type ProviderCategory = 'FREE_NO_KEY' | 'FREE_WITH_KEY' | 'LIBRARY';
/** READY = switched on and set up, but not asked anything since the counts began. BUILT IN = a library, nothing to connect. */
export type ProviderStatus = 'CONNECTED' | 'NOT CONFIGURED' | 'RATE LIMITED' | 'ERROR' | 'DISABLED' | 'READY' | 'BUILT IN';

/** What every answer carries, so each screen can credit where its content came from. */
export interface SourceCredit {
  name: string;
  url: string;
  licence: string;
}

export interface ProviderReport {
  id: string;
  name: string;
  /** Which part of the app uses it, e.g. "Digital Library". */
  area: string;
  category: ProviderCategory;
  status: ProviderStatus;
  enabled: boolean;
  /** The server environment variables it reads. Names only: values are never sent to the app. */
  env: { name: string; set: boolean; required: boolean }[];
  docs: string;
  licence: string;
  note: string;
  canTest: boolean;
  stats: { requests: number; ok: number; errors: number; rateLimited: number; cacheHits: number; lastOkAt: number | null; lastErrorAt: number | null; lastRateLimitedAt: number | null; lastError: string | null };
}
