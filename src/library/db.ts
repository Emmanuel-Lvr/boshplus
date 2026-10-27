import type { AcademicPath } from '@/academic/types';

import type { LibraryPaper } from './api';

/**
 * The phone's own record of the past-paper library, in SQLite: which papers are on this phone (`local_papers`) and which
 * are waiting to be downloaded (`download_queue`). The PDF files themselves live in the app's private documents folder
 * (see files.ts); a `local_papers` row only ever points at a file that was completely downloaded and checked.
 *
 * Every read takes the academic path, like the rest of the app's content (docs/academic-context.md).
 *
 * The SQL runs through a four-method adapter so the same code is tested on Node's own SQLite (src/__tests__) and runs on
 * expo-sqlite in the app (runtime.ts).
 */

export type SqlParam = string | number | null;

export interface SqlDb {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  /** Runs `fn` in one transaction: everything in it is saved, or nothing is. */
  tx(fn: () => Promise<void>): Promise<void>;
}

/** A paper that is on this phone. */
export interface LocalPaper {
  paper: LibraryPaper;
  academicPath: AcademicPath;
  /** The file's name inside the library folder. */
  fileName: string;
  downloadedAt: number;
  lastOpenedAt: number | null;
  /** The page the student was last on (1-based), for "carry on where you stopped". */
  lastPage: number | null;
  pageCount: number | null;
}

export type QueueStatus = 'queued' | 'downloading' | 'failed';

export interface QueueItem {
  paper: LibraryPaper;
  academicPath: AcademicPath;
  status: QueueStatus;
  attempts: number;
  /** A short message for the student when it failed. */
  error: string | null;
  /** Whether trying again by itself makes sense (no network) or the student has to act (Premium, space). */
  retryable: boolean;
  /** Not before this time (ms), for waiting between automatic retries. */
  nextAttemptAt: number;
  createdAt: number;
}

const SCHEMA_VERSION = 1;

const MIGRATIONS: Record<number, string> = {
  1: `
    create table if not exists local_papers (
      paper_id       text primary key not null,
      academic_path  text not null,
      file_name      text not null,
      version        integer not null,
      md5            text not null,
      bytes          integer not null,
      meta           text not null,
      downloaded_at  integer not null,
      last_opened_at integer,
      last_page      integer,
      page_count     integer
    );
    create index if not exists local_papers_path on local_papers (academic_path, downloaded_at desc);
    create table if not exists download_queue (
      paper_id        text primary key not null,
      academic_path   text not null,
      meta            text not null,
      status          text not null check (status in ('queued', 'downloading', 'failed')),
      attempts        integer not null default 0,
      error           text,
      retryable       integer not null default 1,
      next_attempt_at integer not null default 0,
      created_at      integer not null
    );`,
};

/** Creates or upgrades the tables. Safe to call on every start. */
export async function migrate(db: SqlDb): Promise<void> {
  const [row] = await db.all<{ user_version: number }>('pragma user_version');
  let current = row?.user_version ?? 0;
  while (current < SCHEMA_VERSION) {
    const next = current + 1;
    await db.tx(async () => {
      await db.exec(MIGRATIONS[next]);
      await db.exec(`pragma user_version = ${next}`);
    });
    current = next;
  }
}

interface LocalRow {
  paper_id: string;
  academic_path: AcademicPath;
  file_name: string;
  meta: string;
  downloaded_at: number;
  last_opened_at: number | null;
  last_page: number | null;
  page_count: number | null;
}

interface QueueRow {
  paper_id: string;
  academic_path: AcademicPath;
  meta: string;
  status: QueueStatus;
  attempts: number;
  error: string | null;
  retryable: number;
  next_attempt_at: number;
  created_at: number;
}

const parse = (meta: string): LibraryPaper | null => {
  try {
    const p = JSON.parse(meta);
    return p && typeof p.id === 'string' ? (p as LibraryPaper) : null;
  } catch {
    return null;
  }
};

const toLocal = (r: LocalRow): LocalPaper | null => {
  const paper = parse(r.meta);
  return paper ? { paper, academicPath: r.academic_path, fileName: r.file_name, downloadedAt: r.downloaded_at, lastOpenedAt: r.last_opened_at, lastPage: r.last_page, pageCount: r.page_count } : null;
};

const toQueue = (r: QueueRow): QueueItem | null => {
  const paper = parse(r.meta);
  return paper
    ? { paper, academicPath: r.academic_path, status: r.status, attempts: r.attempts, error: r.error, retryable: r.retryable === 1, nextAttemptAt: r.next_attempt_at, createdAt: r.created_at }
    : null;
};

const LOCAL_COLS = 'paper_id, academic_path, file_name, meta, downloaded_at, last_opened_at, last_page, page_count';
const QUEUE_COLS = 'paper_id, academic_path, meta, status, attempts, error, retryable, next_attempt_at, created_at';

export function libraryDb(db: SqlDb) {
  return {
    migrate: () => migrate(db),

    /* ---------------------------------------------------------------- papers on this phone */

    async local(path: AcademicPath, paperId: string): Promise<LocalPaper | null> {
      const [row] = await db.all<LocalRow>(`select ${LOCAL_COLS} from local_papers where paper_id = ? and academic_path = ?`, [paperId, path]);
      return row ? toLocal(row) : null;
    },

    /** This path's downloaded papers, the most recently read (or downloaded) first. */
    async listLocal(path: AcademicPath): Promise<LocalPaper[]> {
      const rows = await db.all<LocalRow>(`select ${LOCAL_COLS} from local_papers where academic_path = ? order by coalesce(last_opened_at, downloaded_at) desc, paper_id`, [path]);
      return rows.map(toLocal).filter((p): p is LocalPaper => !!p);
    },

    /** Every file name the library knows about, on every path (for cleaning up files nobody points at). */
    async allFiles(): Promise<{ paperId: string; fileName: string; academicPath: AcademicPath }[]> {
      const rows = await db.all<{ paper_id: string; file_name: string; academic_path: AcademicPath }>('select paper_id, file_name, academic_path from local_papers');
      return rows.map((r) => ({ paperId: r.paper_id, fileName: r.file_name, academicPath: r.academic_path }));
    },

    async deleteLocal(paperId: string): Promise<string | null> {
      const [row] = await db.all<{ file_name: string }>('select file_name from local_papers where paper_id = ?', [paperId]);
      await db.run('delete from local_papers where paper_id = ?', [paperId]);
      return row?.file_name ?? null;
    },

    async opened(paperId: string, now: number): Promise<void> {
      await db.run('update local_papers set last_opened_at = ? where paper_id = ?', [now, paperId]);
    },

    async savePage(paperId: string, page: number, pageCount: number | null): Promise<void> {
      await db.run('update local_papers set last_page = ?, page_count = coalesce(?, page_count) where paper_id = ?', [Math.max(1, Math.floor(page)), pageCount, paperId]);
    },

    /**
     * The download is complete and checked: the paper is now on this phone and leaves the queue, in one transaction.
     * Reading position is kept when a newer copy replaces an older one. Returns the file name it replaced, if any.
     */
    async promote(item: { paper: LibraryPaper; academicPath: AcademicPath }, fileName: string, now: number): Promise<string | null> {
      let replaced: string | null = null;
      await db.tx(async () => {
        const [old] = await db.all<{ file_name: string }>('select file_name from local_papers where paper_id = ?', [item.paper.id]);
        replaced = old && old.file_name !== fileName ? old.file_name : null;
        await db.run(
          `insert into local_papers (paper_id, academic_path, file_name, version, md5, bytes, meta, downloaded_at, last_opened_at, last_page, page_count)
           values (?, ?, ?, ?, ?, ?, ?, ?, null, null, ?)
           on conflict (paper_id) do update set academic_path = excluded.academic_path, file_name = excluded.file_name, version = excluded.version,
             md5 = excluded.md5, bytes = excluded.bytes, meta = excluded.meta, downloaded_at = excluded.downloaded_at,
             page_count = coalesce(excluded.page_count, local_papers.page_count)`,
          [item.paper.id, item.academicPath, fileName, item.paper.version, item.paper.md5, item.paper.bytes, JSON.stringify(item.paper), now, item.paper.pages],
        );
        await db.run('delete from download_queue where paper_id = ?', [item.paper.id]);
      });
      return replaced;
    },

    /* ---------------------------------------------------------------- the queue */

    /** Adds a paper to the queue (or puts a failed one back in line). Returns false when it is already waiting or downloading. */
    async enqueue(paper: LibraryPaper, path: AcademicPath, now: number): Promise<boolean> {
      const r = await db.run(
        `insert into download_queue (paper_id, academic_path, meta, status, attempts, error, retryable, next_attempt_at, created_at)
         values (?, ?, ?, 'queued', 0, null, 1, 0, ?)
         on conflict (paper_id) do update set academic_path = excluded.academic_path, meta = excluded.meta, status = 'queued', attempts = 0,
           error = null, retryable = 1, next_attempt_at = 0
         where download_queue.status = 'failed'`,
        [paper.id, path, JSON.stringify(paper), now],
      );
      return r.changes > 0;
    },

    async queue(path?: AcademicPath): Promise<QueueItem[]> {
      const rows = path
        ? await db.all<QueueRow>(`select ${QUEUE_COLS} from download_queue where academic_path = ? order by created_at, paper_id`, [path])
        : await db.all<QueueRow>(`select ${QUEUE_COLS} from download_queue order by created_at, paper_id`);
      return rows.map(toQueue).filter((q): q is QueueItem => !!q);
    },

    /** The next paper to download now: the oldest one waiting whose retry time has come. */
    async nextReady(now: number): Promise<QueueItem | null> {
      const [row] = await db.all<QueueRow>(`select ${QUEUE_COLS} from download_queue where status = 'queued' and next_attempt_at <= ? order by created_at, paper_id limit 1`, [now]);
      return row ? toQueue(row) : null;
    },

    /** When the next waiting retry is due (ms), or null when nothing is waiting. */
    async nextWake(): Promise<number | null> {
      const [row] = await db.all<{ t: number | null }>("select min(next_attempt_at) as t from download_queue where status = 'queued'");
      return row?.t ?? null;
    },

    async markDownloading(paperId: string, paper: LibraryPaper): Promise<void> {
      await db.run("update download_queue set status = 'downloading', meta = ? where paper_id = ?", [JSON.stringify(paper), paperId]);
    },

    /** A failed try: back in line after `retryAt`, or failed for good (the student decides). */
    async markFailed(paperId: string, error: string, retryable: boolean, retryAt: number | null): Promise<void> {
      await db.run(
        `update download_queue set attempts = attempts + 1, error = ?, retryable = ?, status = ?, next_attempt_at = ? where paper_id = ?`,
        [error, retryable ? 1 : 0, retryAt === null ? 'failed' : 'queued', retryAt ?? 0, paperId],
      );
    },

    async dequeue(paperId: string): Promise<boolean> {
      return (await db.run('delete from download_queue where paper_id = ?', [paperId])).changes > 0;
    },

    /** After a restart nothing is really downloading: those papers go back in line, and are tried at once. */
    async requeueInterrupted(): Promise<number> {
      return (await db.run("update download_queue set status = 'queued', next_attempt_at = 0 where status = 'downloading'")).changes;
    },

    /* ---------------------------------------------------------------- whole-library changes */

    /** The academic path changed: forget the other paths' papers and queue. Returns the files to delete. */
    async keepOnly(path: AcademicPath): Promise<string[]> {
      let files: string[] = [];
      await db.tx(async () => {
        files = (await db.all<{ file_name: string }>('select file_name from local_papers where academic_path <> ?', [path])).map((r) => r.file_name);
        await db.run('delete from local_papers where academic_path <> ?', [path]);
        await db.run('delete from download_queue where academic_path <> ?', [path]);
      });
      return files;
    },

    /** Another student is signing in (or this one signed out): everything goes. */
    async clear(): Promise<void> {
      await db.tx(async () => {
        await db.run('delete from local_papers');
        await db.run('delete from download_queue');
      });
    },
  };
}

export type LibraryDb = ReturnType<typeof libraryDb>;
