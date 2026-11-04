import type { PastPaper } from '@/data/past-questions';
import type { LibraryPaper, PaperCheck } from '@/library/api';
import type { LocalPaper, QueueItem } from '@/library/db';
import type { PaperDownload } from '@/store/papers';

/**
 * My Study Library: everything this student keeps on the phone, from every source, in one list. Official past papers come
 * from the download manager (src/library: finished files and the queue); Ollie's papers as PDFs from src/lib/pdf. Typed HND
 * revision PDFs open from a link and are not kept, so they are not here.
 */

export interface OfficialEntry {
  /** The paper as it should be shown: with the newer version when the library has a corrected copy. */
  paper: LibraryPaper;
  onPhone: boolean;
  /** The library no longer has it (withdrawn): the copy on the phone stays, but will not be updated. */
  gone: boolean;
}

/**
 * The official papers on the phone or on their way: those still downloading, waiting or failed first (they need watching),
 * then the downloaded ones, most recently opened or downloaded first.
 */
export function officialEntries(local: readonly LocalPaper[], queue: readonly QueueItem[], checks: Readonly<Record<string, PaperCheck>>): OfficialEntry[] {
  const onPhone = new Set(local.map((l) => l.paper.id));
  const pending = queue.filter((q) => !onPhone.has(q.paper.id)).sort((a, b) => a.createdAt - b.createdAt).map((q) => ({ paper: q.paper, onPhone: false, gone: false }));
  const done = [...local]
    .sort((a, b) => (b.lastOpenedAt ?? b.downloadedAt) - (a.lastOpenedAt ?? a.downloadedAt))
    .map((l) => {
      const check = checks[l.paper.id];
      const newer = check?.status === 'published' && check.version && check.version > l.paper.version ? check.version : null;
      return { paper: newer ? { ...l.paper, version: newer } : l.paper, onPhone: true, gone: check?.status === 'gone' };
    });
  return [...pending, ...done];
}

export interface PdfEntry {
  paper: PastPaper;
  bytes: number;
  at: number;
}

/** Ollie's papers saved as PDFs, newest first. A PDF whose paper is no longer on the phone is left out. */
export function pdfEntries(downloads: Readonly<Record<string, PaperDownload>>, papers: readonly PastPaper[]): PdfEntry[] {
  const byId = new Map(papers.map((p) => [p.id, p]));
  return Object.entries(downloads)
    .flatMap(([id, d]) => {
      const paper = byId.get(id);
      return paper ? [{ paper, bytes: d.bytes, at: d.at }] : [];
    })
    .sort((a, b) => b.at - a.at);
}

/** Space BoshPlus's papers take on the phone. */
export const bytesUsed = (local: readonly LocalPaper[], pdfs: readonly PdfEntry[]) => local.reduce((n, l) => n + l.paper.bytes, 0) + pdfs.reduce((n, p) => n + p.bytes, 0);

/** The share of the phone's free space the papers take, for the bar (at least a sliver when anything is kept). */
export function usedShare(used: number, free: number | null): number {
  if (free === null || used <= 0) return used > 0 ? 2 : 0;
  return Math.max(2, Math.min(100, Math.round((used / (used + free)) * 100)));
}

/** "2.3 MB", "5.1 GB". */
export const formatStorage = (bytes: number) => (bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} GB` : bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(0, Math.round(bytes / 1000))} KB`);
