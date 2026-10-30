import { getSubject, getSubjectsForAcademicPath, pathInfo, type AcademicPath, type Subject } from '@/academic';
import { getPaperSubject, type PastPaper } from '@/data/past-questions';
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
  /** The practice papers the AI has written for this student on this path. */
  papers: PastPaper[];
  /** Subject ids the student studies; empty means "every subject of the path". */
  subjectIds: string[];
  saved: string[];
  downloads: Record<string, PaperDownload>;
  sessions: Record<string, PaperSession>;
}

/** The path's papers. The one place the library gets papers from. */
const pathPapers = (ctx: LibraryContext) => ctx.papers;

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
    Number(hasProgress(ctx, b)) - Number(hasProgress(ctx, a)) || Number(b.free) - Number(a.free) || (b.createdAt ?? b.year) - (a.createdAt ?? a.year);
}

export interface LibrarySubject {
  id: string;
  key: Subject['key'];
  name: string;
  icon: string;
  papers: number;
}

/** The subjects shown as quick filters: the student's own, or every subject of the path when they have not picked any. Each can have papers written for it, so none is left out for having none yet (GCE). */
export function librarySubjects(ctx: LibraryContext): LibrarySubject[] {
  // HND and BTS papers are about the student's programme, not about one of the generic subjects: show the programmes that have papers, named as the papers name them.
  if (ctx.academicPath === 'HND' || ctx.academicPath === 'BTS') {
    const byId = new Map<string, LibrarySubject>();
    for (const p of pathPapers(ctx)) {
      const subject = getPaperSubject(p);
      const have = byId.get(subject.id);
      byId.set(subject.id, have ? { ...have, papers: have.papers + 1 } : { id: subject.id, key: subject.key, name: subject.name, icon: subject.icon, papers: 1 });
    }
    return [...byId.values()];
  }
  const mine = ctx.subjectIds.map((id) => getSubject(id)).filter((s): s is Subject => !!s && s.academicPath === ctx.academicPath);
  const subjects = mine.length ? mine : getSubjectsForAcademicPath(ctx.academicPath);
  return subjects.map((s) => ({ id: s.id, key: s.key, name: s.name, icon: s.icon, papers: pathPapers(ctx).filter((p) => p.subjectId === s.id).length }));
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
  const haystack = `${getPaperSubject(paper).name} ${paper.subject} ${info.short} ${info.label} ${paper.label} paper ${paper.paper} ${paper.title}`.toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/** The paper to put in the "Continue where you left off" card: the most recently started unfinished one. */
export function continuePaper(ctx: LibraryContext): PastPaper | undefined {
  return pathPapers(ctx).filter((p) => hasProgress(ctx, p)).sort((a, b) => ctx.sessions[b.id].at - ctx.sessions[a.id].at)[0];
}
