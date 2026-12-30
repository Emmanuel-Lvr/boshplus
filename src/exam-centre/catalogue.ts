import type { AcademicPath } from '@/academic/types';
import type { LibraryPaper } from '@/library/api';

/**
 * The Exam Centre's one catalogue, made of three sources that each keep their own home: official past papers (the PDF library,
 * /api/papers), past papers typed up question by question (HND only, /api/hnd) and Ollie's practice papers (written by the AI,
 * kept on the phone). Every card says which source it is, and an AI paper is never shown as an official one.
 */

export type ExamSource = 'official' | 'typed' | 'ai';
/** `phone` is the papers saved on this phone: it needs no connection. */
export type SourceFilter = 'all' | ExamSource | 'phone';

/** The sources a student on `path` can see, in display order. Typed papers exist for HND only. */
export const sourcesFor = (path: AcademicPath): ExamSource[] => (path === 'HND' ? ['ai', 'official', 'typed'] : ['ai', 'official']);

export const filtersFor = (path: AcademicPath): SourceFilter[] => ['all', ...sourcesFor(path), 'phone'];

/** A source filter from a link parameter; anything this student cannot see falls back to all. */
export const sourceFrom = (path: AcademicPath, value: unknown): SourceFilter => (filtersFor(path).includes(value as SourceFilter) ? (value as SourceFilter) : 'all');

/** How many papers of each source "All" shows before its "See all" (Ollie's stand side by side, so a few more fit). */
export const PREVIEW = 3;
export const PREVIEW_AI = 6;

/** A search is sent once it has this many characters (the servers ignore shorter ones). */
export const MIN_QUERY = 2;

/** The query to send, or undefined while it is too short to search. */
export const searchTerm = (query: string) => {
  const q = query.trim();
  return q.length >= MIN_QUERY ? q : undefined;
};

/*
 * A paper's page is opened from a list that already has the paper, so the list leaves it here and the page reads it back,
 * without a second request. A page opened from an old link finds nothing and falls back to the phone's own downloads.
 */
const seen = new Map<string, LibraryPaper>();
const SEEN_MAX = 200;

export function rememberPaper(paper: LibraryPaper): void {
  seen.delete(paper.id);
  seen.set(paper.id, paper);
  if (seen.size > SEEN_MAX) seen.delete(seen.keys().next().value as string);
}

export const recallPaper = (id: string | undefined): LibraryPaper | undefined => (id ? seen.get(id) : undefined);
