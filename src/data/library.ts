import { pathInfo, type AcademicPath, type Subject } from '@/academic';
import { getPastPapers, getPaperSubjects, getPaperSubject, type PastPaper } from '@/data/past-questions';
import type { PaperDownload, PaperSession } from '@/store/papers';

/** Filters inside the library. The library is already limited to the student's academic path, so there is no GCE / HND chip. */
export type LibraryChip = 'for-you' | 'all' | 'saved' | 'downloaded';

export const LIBRARY_CHIPS: { id: LibraryChip; label: string }[] = [
  { id: 'for-you', label: 'For You' },
  { id: 'all', label: 'All Papers' },
  { id: 'saved', label: 'Saved' },
  { id: 'downloaded', label: 'Downloaded' },
];

export interface LibraryContext {
  /** Every list in the library is built from this path's papers only. */
  academicPath: AcademicPath;
  /** Subject ids the student studies; empty means "every subject of the path". */
  subjectIds: string[];
  saved: string[];
  downloads: Record<string, PaperDownload>;
  sessions: Record<string, PaperSession>;
}

/** The path's papers. The one place the library gets papers from. */
const pathPapers = (ctx: LibraryContext) => getPastPapers(ctx.academicPath);

const CARD_LABEL: Record<AcademicPath, string> = { GCE_OL: 'GCE O LEVEL', GCE_AL: 'GCE A LEVEL', HND: 'HND', BTS: 'BTS' };

/** Exam label on a paper card. */
export const examLabel = (paper: PastPaper) => CARD_LABEL[paper.academicPath];

export const hasProgress = (ctx: LibraryContext, paper: PastPaper) => !!ctx.sessions[paper.id];

/** 0-100 share of the paper's questions already answered in an unfinished attempt. */
export const progressPct = (ctx: LibraryContext, paper: PastPaper) => {
  const s = ctx.sessions[paper.id];
  return s ? Math.round((s.answers.length / paper.questions.length) * 100) : 0;
};

/** In-progress papers first, then free ones, then newest. */
function byRelevance(ctx: LibraryContext) {
  return (a: PastPaper, b: PastPaper) =>
    Number(hasProgress(ctx, b)) - Number(hasProgress(ctx, a)) || Number(b.free) - Number(a.free) || b.year - a.year;
}

export interface LibrarySubject {
  id: string;
  key: Subject['key'];
  name: string;
  icon: string;
  papers: number;
}

/** The subjects shown as quick filters: the student's own that have papers, or every subject of the path that has papers. */
export function librarySubjects(ctx: LibraryContext): LibrarySubject[] {
  const papers = pathPapers(ctx);
  const withPapers = getPaperSubjects(ctx.academicPath).map((s) => ({ id: s.id, key: s.key, name: s.name, icon: s.icon, papers: papers.filter((p) => p.subjectId === s.id).length }));
  const mine = withPapers.filter((s) => ctx.subjectIds.includes(s.id));
  // They picked only subjects we have no papers for yet: show the path's papers rather than nothing.
  return mine.length ? mine : withPapers;
}

export function papersForChip(chip: LibraryChip, ctx: LibraryContext): PastPaper[] {
  const sorted = [...pathPapers(ctx)].sort(byRelevance(ctx));
  switch (chip) {
    case 'all':
      return sorted;
    case 'saved':
      return sorted.filter((p) => ctx.saved.includes(p.id));
    case 'downloaded':
      return sorted.filter((p) => !!ctx.downloads[p.id]);
    case 'for-you': {
      const ids = new Set(librarySubjects(ctx).map((s) => s.id));
      return sorted.filter((p) => ids.has(p.subjectId));
    }
  }
}

/** Case-insensitive match on subject, path, year, paper number and title. */
export function matchesSearch(paper: PastPaper, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const info = pathInfo(paper.academicPath);
  const haystack = `${getPaperSubject(paper).name} ${info.short} ${info.label} ${paper.year} paper ${paper.paper} ${paper.title}`.toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/** The paper to put in the "Continue where you left off" card: the most recently started unfinished one. */
export function continuePaper(ctx: LibraryContext): PastPaper | undefined {
  return pathPapers(ctx).filter((p) => hasProgress(ctx, p)).sort((a, b) => ctx.sessions[b.id].at - ctx.sessions[a.id].at)[0];
}
