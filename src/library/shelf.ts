import type { AcademicPath } from '@/academic/types';
import type { PaperSummary } from '@/hnd/api';

import type { LibraryPaper } from './api';
import type { LocalPaper } from './db';
import { canRead, type RowState } from './state';
import type { PaperWork } from './work';

/** The rules of the past-paper shelf (canvas "BoshPlus Past Papers redesign"): shelves, booklets and what each one shows. */

const plain = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/* ------------------------------------------------------------------------------------------------ colours */

/** A booklet's cover and its darker edge. White text reads on every one of them. */
export type Cover = readonly [main: string, edge: string];
export const OWN_COVER: Cover = ['#7c4dff', '#5a2fd6'];
const COVERS: readonly Cover[] = [
  ['#3450d8', '#2439ab'],
  ['#b8296b', '#8f1c51'],
  ['#0b7285', '#085565'],
  ['#6a3be8', '#4f27bb'],
  ['#b4500a', '#8a3c06'],
  ['#11803c', '#0a5c2a'],
  ['#8a5a00', '#684300'],
  ['#0f766e', '#0b5852'],
];
/** Subjects with a colour of their own, by a word of their name; any other gets one that never changes. */
const NAMED: readonly [string, number][] = [
  ['engineering mathematics', 7],
  ['math', 0],
  ['french', 1],
  ['francais', 1],
  ['system analysis', 2],
  ['systems analysis', 2],
  ['information system', 3],
  ['english', 4],
  ['anglais', 4],
  ['digital literacy', 5],
  ['biology', 5],
  ['law', 6],
  ['droit', 6],
];

export function coverOf(subject: string | null | undefined): Cover {
  const name = plain(subject);
  const named = NAMED.find(([word]) => name.includes(word));
  if (named) return COVERS[named[1]];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COVERS[h % COVERS.length];
}

/** `share` of `a` mixed into `b` (both #rrggbb). */
export function mix(a: string, b: string, share: number): string {
  const part = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(part(a, i) * share + part(b, i) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
}

/* ------------------------------------------------------------------------------------------------ booklets */

/** How a booklet stands on its shelf. */
export type SpineLook = 'pale' | 'saving' | 'saved' | 'now' | 'done' | 'locked' | 'closed';

export function spineLook(state: RowState, work: PaperWork | undefined, reading: boolean): SpineLook {
  switch (state.kind) {
    case 'expired':
      return 'closed';
    case 'locked':
      return 'locked';
    case 'downloading':
    case 'waiting':
      return 'saving';
    case 'read':
    case 'update':
      return work?.doneAt ? 'done' : reading ? 'now' : 'saved';
    default:
      return 'pale';
  }
}

/** A thicker paper is a taller booklet. */
export const spineHeight = (pages: number | null) => Math.round(76 + Math.min(pages ?? 4, 9) * 2.6);

/** What the spine says: the year, or the paper's own short name when it has none. */
export const spineLabel = (p: Pick<LibraryPaper, 'year' | 'paperNumber'>) => (p.year ? String(p.year) : p.paperNumber ? `P${p.paperNumber}` : '–');

export interface ShelfOf {
  key: string;
  subjectId: string | null;
  name: string;
  papers: LibraryPaper[];
}

/** One shelf for each subject, its newest paper first. The subject being read comes first, the rest in name order. */
export function shelvesOf(papers: readonly LibraryPaper[], readingId: string | null): ShelfOf[] {
  const by = new Map<string, ShelfOf>();
  for (const p of papers) {
    const key = p.subjectId ?? plain(p.subject);
    const shelf = by.get(key) ?? { key, subjectId: p.subjectId, name: p.subject, papers: [] };
    if (!shelf.papers.some((x) => x.id === p.id)) shelf.papers.push(p);
    by.set(key, shelf);
  }
  for (const s of by.values()) s.papers.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (a.paperNumber ?? '').localeCompare(b.paperNumber ?? '') || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title));
  const first = (s: ShelfOf) => (readingId && s.papers.some((p) => p.id === readingId) ? 0 : 1);
  return [...by.values()].sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name));
}

/** The paper to carry on with: the last one opened that can still be read and is not finished. */
export function carryOnWith(papers: readonly LocalPaper[], work: Readonly<Record<string, PaperWork>>, premium: boolean): LocalPaper | null {
  return papers.filter((l) => l.lastOpenedAt && !work[l.paper.id]?.doneAt && canRead(l, premium)).sort((a, b) => b.lastOpenedAt! - a.lastOpenedAt!)[0] ?? null;
}

/** "Discrete Mathematics 2025", with the paper number when the subject has more than one paper that year. */
export function shortTitle(p: Pick<LibraryPaper, 'subject' | 'year' | 'paperNumber' | 'title'>): string {
  if (!p.subject) return p.title;
  return [p.subject, p.year, p.paperNumber && p.paperNumber !== '1' ? `P${p.paperNumber}` : null].filter(Boolean).join(' ');
}

export const PATH_LABEL: Record<AcademicPath, string> = { GCE_OL: 'O Level', GCE_AL: 'A Level', HND: 'HND', BTS: 'BTS' };

/* ------------------------------------------------------------------------------------------------ typed papers */

/**
 * The typed version of a scanned HND paper: the same subject and year, and the same paper number where both have one. Only
 * when exactly one fits. A guess would tick off the wrong questions, so an uncertain match is no match.
 */
export function typedMatch(paper: Pick<LibraryPaper, 'academicPath' | 'subject' | 'subjectCode' | 'year' | 'paperNumber' | 'kind'>, typed: readonly PaperSummary[]): PaperSummary | null {
  if (paper.academicPath !== 'HND' || !paper.year || (paper.kind !== 'question_paper' && paper.kind !== 'specimen')) return null;
  const same = typed.filter((x) => x.year === paper.year && plain(x.subject) === plain(paper.subject) && (!x.paperNumber || !paper.paperNumber || plain(x.paperNumber) === plain(paper.paperNumber)) && (!x.subjectCode || !paper.subjectCode || plain(x.subjectCode) === plain(paper.subjectCode)));
  return same.length === 1 ? same[0] : null;
}

/* ------------------------------------------------------------------------------------------------ search */

/** Papers whose subject, code, title or year has every word typed, for searching the shelf with no connection. */
export function findPapers(papers: readonly LibraryPaper[], query: string, year?: number): LibraryPaper[] {
  const words = plain(query).split(' ').filter(Boolean);
  return papers.filter((p) => {
    if (year && p.year !== year) return false;
    const hay = plain([p.subject, p.subjectCode, p.title, p.year, p.session].filter(Boolean).join(' '));
    return words.every((w) => hay.includes(w));
  });
}
