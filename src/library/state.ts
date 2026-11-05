import { t } from '@/i18n';

import type { LibraryPaper } from './api';
import type { LocalPaper, QueueItem } from './db';
import type { DownloadProgress } from './manager';

/** What a paper's button shows and does, from what is on the phone, in the queue, and the student's Premium. */
export type RowState =
  | { kind: 'read'; local: LocalPaper }
  /** On the phone, and the library has a newer copy. It can still be read. */
  | { kind: 'update'; local: LocalPaper }
  /** On the phone, but it is a Premium paper and Premium has ended: the copy stays, it does not open. */
  | { kind: 'expired'; local: LocalPaper }
  | { kind: 'downloading'; pct: number }
  | { kind: 'waiting'; note: string | null }
  | { kind: 'failed'; message: string; retryable: boolean }
  | { kind: 'locked' }
  | { kind: 'download' };

export function rowState(paper: LibraryPaper, local: LocalPaper | undefined, queued: QueueItem | undefined, progress: DownloadProgress | undefined, premium: boolean): RowState {
  if (queued?.status === 'downloading' || progress) {
    // Number(): a byte count that arrived as a BigInt cannot be divided or multiplied with ordinary numbers.
    const written = Number(progress?.bytesWritten ?? 0);
    const total = Number(progress?.totalBytes ?? 0);
    const pct = total > 0 && Number.isFinite(written) ? Math.max(0, Math.min(100, Math.round((written / total) * 100))) : 0;
    return { kind: 'downloading', pct };
  }
  if (queued?.status === 'queued') return { kind: 'waiting', note: queued.attempts > 0 ? queued.error : null };
  if (queued?.status === 'failed') return { kind: 'failed', message: queued.error ?? t('library.fail.failed'), retryable: queued.retryable };
  if (local) {
    if (local.paper.access === 'premium' && !premium) return { kind: 'expired', local };
    return paper.version > local.paper.version ? { kind: 'update', local } : { kind: 'read', local };
  }
  if (paper.access === 'premium' && !premium) return { kind: 'locked' };
  return { kind: 'download' };
}

/** A downloaded paper the reader may open: free, or Premium while the student has Premium (checked offline from its end date). */
export const canRead = (local: LocalPaper, premium: boolean) => local.paper.access === 'free' || premium;
